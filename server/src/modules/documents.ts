import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { prisma } from "../db.ts";
import { requirePerm, has } from "../plugins/auth.ts";
import { forbidden, notFound } from "../lib/errors.ts";
import { genererPDF, fcfa, nb, dateFr, type DocSpec } from "../services/pdf.ts";
import { genererExcel, type FeuilleSpec } from "../services/excel.ts";
import { lib } from "../lib/libelles.ts";
import { periode, ymd } from "../lib/util.ts";
import { syntheseFinanciere } from "../services/stats.ts";
import { etatCaisse } from "./finances.ts";

const nomClient = (c?: { nom: string; prenom: string | null } | null) => (c ? `${c.prenom ?? ""} ${c.nom}`.trim() : "Client comptoir");

async function envoyerPDF(req: FastifyRequest, rep: FastifyReply, spec: DocSpec, type: string, entite: string, entiteId: string | null) {
  const buf = await genererPDF(spec);
  await prisma.document.create({ data: { type, reference: spec.numero ?? spec.titre, entite, entiteId, format: "PDF", genereParId: req.user.id } });
  const nom = `${type}-${(spec.numero ?? ymd(new Date())).replace(/[^\w-]/g, "_")}.pdf`;
  return rep.header("Content-Type", "application/pdf").header("Content-Disposition", `inline; filename="${nom}"`).send(buf);
}
async function envoyerExcel(req: FastifyRequest, rep: FastifyReply, feuilles: FeuilleSpec[], nom: string) {
  const buf = await genererExcel(feuilles);
  await prisma.document.create({ data: { type: nom, reference: nom, entite: "export", format: "XLSX", genereParId: req.user.id } });
  return rep.header("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
    .header("Content-Disposition", `attachment; filename="${nom}-${ymd(new Date())}.xlsx"`).send(buf);
}

export default async function documentsRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);
  const docs = requirePerm("documents.generer");

  // ── Reçu de paiement
  app.get("/api/documents/recu/:id", { preHandler: requirePerm("documents.generer", "paiements.encaisser") }, async (req, rep) => {
    const p = await prisma.paiement.findUnique({ where: { id: (req.params as { id: string }).id }, include: { client: true, intervention: true, commande: true, vente: true } });
    if (!p) throw notFound();
    if (!has(req, "documents.generer") && p.intervention?.agentId !== req.user.employeId) throw forbidden();
    const ref = p.intervention?.numero ?? p.commande?.numero ?? p.vente?.numero ?? "—";
    const total = p.intervention?.montantTotal ?? p.commande?.montantTotal ?? p.vente?.montantTotal ?? p.montant;
    const paye = p.intervention?.montantPaye ?? p.commande?.montantPaye ?? p.vente?.montantPaye ?? p.montant;
    return envoyerPDF(req, rep, {
      titre: p.annule ? "Reçu de paiement (ANNULÉ)" : "Reçu de paiement", numero: p.numeroRecu, date: p.date, format: "A5",
      blocs: [{ titre: "Paiement", lignes: [["Client", nomClient(p.client)], ["Téléphone", p.client?.telephone ?? "—"], ["Activité", lib(p.activite)], ["Référence", ref], ["Mode", lib(p.mode)], ...(p.reference ? [["Réf. transaction", p.reference] as [string, string]] : [])] }],
      totaux: [["Montant reçu", fcfa(p.montant), true], ["Montant total de l'opération", fcfa(total)], ["Total déjà payé", fcfa(paye)], ["Reste à payer", fcfa(total - paye)]],
      notes: p.annule ? [`Paiement annulé : ${p.motifAnnulation ?? ""}`] : [],
      signatures: ["Le client", "Pour la NLA"],
    }, "recu", "paiement", p.id);
  });

  // ── Bon de dépôt (client) et bon de travail (agents)
  async function chargerCommande(id: string) {
    const c = await prisma.commandeLaverie.findUnique({ where: { id }, include: { client: true, agent: true, details: { include: { prestation: true } }, etapes: { orderBy: { date: "asc" } }, paiements: { where: { annule: false } } } });
    if (!c) throw notFound();
    return c;
  }
  app.get("/api/documents/bon-depot/:id", { preHandler: requirePerm("documents.generer", "commandes.gerer") }, async (req, rep) => {
    const c = await chargerCommande((req.params as { id: string }).id);
    return envoyerPDF(req, rep, {
      titre: "Bon de dépôt", numero: c.numero, date: c.dateDepot, format: "A5", grandCode: `TICKET ${c.ticket}`,
      blocs: [{ titre: "Client", lignes: [["Nom", nomClient(c.client)], ["Téléphone", c.client.telephone], ["Retrait prévu", dateFr(c.datePrevueRetrait)]] }],
      tableau: { colonnes: [{ titre: "Article", largeur: 30 }, { titre: "Traitement", largeur: 30 }, { titre: "Qté", largeur: 8, align: "right" }, { titre: "P.U.", largeur: 15, align: "right" }, { titre: "Montant", largeur: 17, align: "right" }],
        lignes: c.details.map((d) => [d.article, d.prestation.libelle, String(d.quantite), fcfa(d.prixUnitaire), fcfa(d.montant)]) },
      totaux: [...(c.remise ? [["Remise", "- " + fcfa(c.remise)] as [string, string]] : []), ["Total", fcfa(c.montantTotal), true], ["Acompte / payé", fcfa(c.montantPaye)], ["Reste à payer", fcfa(c.montantTotal - c.montantPaye)]],
      notes: ["Présentez ce ticket pour retirer votre linge.", ...(c.observations ? [`Observations : ${c.observations}`] : [])],
      signatures: ["Le client", "L'agent de réception"],
    }, "bon_depot", "commande", c.id);
  });

  app.get("/api/documents/bon-travail/:id", { preHandler: requirePerm("documents.generer", "commandes.suivi") }, async (req, rep) => {
    const c = await chargerCommande((req.params as { id: string }).id);
    const flags = (p: { inclutLavage: boolean; inclutSechage: boolean; inclutRepassage: boolean; inclutPliage: boolean }) =>
      [p.inclutLavage && "Lavage", p.inclutSechage && "Séchage", p.inclutRepassage && "Repassage", p.inclutPliage && "Pliage"].filter(Boolean).join(" + ") || "—";
    return envoyerPDF(req, rep, {
      titre: "Fiche de travail", numero: c.numero, date: c.dateDepot, grandCode: c.ticket,
      blocs: [
        { titre: "Commande", lignes: [["Client", nomClient(c.client)], ["Téléphone", c.client.telephone], ["Retrait prévu", dateFr(c.datePrevueRetrait)], ["Statut", lib(c.statut)]] },
        { titre: "Responsable", lignes: [["Agent", c.agent ? `${c.agent.prenom} ${c.agent.nom}` : "—"], ["Nb articles", String(c.details.reduce((s, d) => s + d.quantite, 0))]] },
      ],
      tableau: { colonnes: [{ titre: "Article", largeur: 26 }, { titre: "Qté", largeur: 7, align: "right" }, { titre: "Prestation", largeur: 24 }, { titre: "Opérations", largeur: 25 }, { titre: "Fait", largeur: 9 }, { titre: "Obs.", largeur: 9 }],
        lignes: c.details.map((d) => [d.article, String(d.quantite), d.prestation.libelle, flags(d.prestation), "[  ]", d.observations ?? ""]) },
      tableaux: [{ titre: "Suivi des étapes", colonnes: [{ titre: "Étape", largeur: 30 }, { titre: "Date / heure", largeur: 25 }, { titre: "Agent", largeur: 25 }, { titre: "Visa", largeur: 20 }],
        lignes: ["TRI", "LAVAGE", "SECHAGE", "REPASSAGE", "PLIAGE", "CONTROLE_QUALITE", "PREPARATION"].map((e) => {
          const fait = c.etapes.find((x) => x.etape === e);
          return [lib(e), fait ? dateFr(fait.date, true) : "", "", ""];
        }) }],
      notes: c.observations ? [`Observations : ${c.observations}`] : [],
    }, "bon_travail", "commande", c.id);
  });

  // ── Factures
  app.get("/api/documents/facture/commande/:id", { preHandler: docs }, async (req, rep) => {
    const c = await chargerCommande((req.params as { id: string }).id);
    return envoyerPDF(req, rep, {
      titre: "Facture", numero: c.numero.replace("CMD", "FAC-CMD"), date: new Date(),
      blocs: [{ titre: "Client", lignes: [["Nom", nomClient(c.client)], ["Code", c.client.code], ["Téléphone", c.client.telephone], ["Adresse", [c.client.quartier, c.client.adresse].filter(Boolean).join(", ")]] },
        { titre: "Commande", lignes: [["N° commande", c.numero], ["Ticket", c.ticket], ["Date de dépôt", dateFr(c.dateDepot)], ["Statut", lib(c.statut)]] }],
      tableau: { colonnes: [{ titre: "Désignation", largeur: 45 }, { titre: "Qté", largeur: 10, align: "right" }, { titre: "Prix unitaire", largeur: 20, align: "right" }, { titre: "Montant", largeur: 25, align: "right" }],
        lignes: c.details.map((d) => [`${d.article} – ${d.prestation.libelle}`, String(d.quantite), fcfa(d.prixUnitaire), fcfa(d.montant)]) },
      totaux: [["Sous-total", fcfa(c.montantBrut)], ...(c.remise ? [["Remise", "- " + fcfa(c.remise)] as [string, string]] : []), ["Total à payer", fcfa(c.montantTotal), true], ["Déjà payé", fcfa(c.montantPaye)], ["Reste dû", fcfa(c.montantTotal - c.montantPaye)]],
      signatures: ["Le client", "La Direction"],
    }, "facture", "commande", c.id);
  });

  app.get("/api/documents/facture/vente/:id", { preHandler: docs }, async (req, rep) => {
    const v = await prisma.vente.findUnique({ where: { id: (req.params as { id: string }).id }, include: { client: true, details: true } });
    if (!v) throw notFound();
    return envoyerPDF(req, rep, {
      titre: v.statut === "ANNULEE" ? "Facture (ANNULÉE)" : "Facture", numero: v.numero.replace("VTE", "FAC-VTE"), date: v.date,
      blocs: [{ titre: "Client", lignes: [["Nom", nomClient(v.client)], ["Téléphone", v.client?.telephone ?? "—"]] }, { titre: "Vente", lignes: [["N° vente", v.numero], ["Date", dateFr(v.date, true)]] }],
      tableau: { colonnes: [{ titre: "Produit", largeur: 40 }, { titre: "Qté", largeur: 10, align: "right" }, { titre: "Prix unitaire", largeur: 17, align: "right" }, { titre: "Remise", largeur: 13, align: "right" }, { titre: "Montant", largeur: 20, align: "right" }],
        lignes: v.details.map((d) => [d.designation, nb(d.quantite), fcfa(d.prixUnitaire), d.remise ? fcfa(d.remise) : "", fcfa(d.montant)]) },
      totaux: [["Sous-total", fcfa(v.montantBrut)], ...(v.remise ? [["Remise globale", "- " + fcfa(v.remise)] as [string, string]] : []), ["Total", fcfa(v.montantTotal), true], ["Payé", fcfa(v.montantPaye)], ["Reste dû", fcfa(v.montantTotal - v.montantPaye)]],
      signatures: ["Le client", "Le gestionnaire commercial"],
    }, "facture", "vente", v.id);
  });

  async function chargerIntervention(req: FastifyRequest, id: string) {
    const i = await prisma.interventionMobile.findUnique({ where: { id }, include: { client: true, agent: true, tricycle: true, details: true, paiements: { where: { annule: false } } } });
    if (!i) throw notFound();
    if (!has(req, "interventions.voir_toutes") && i.agentId !== req.user.employeId) throw forbidden();
    return i;
  }
  const lignesIntervention = (i: Awaited<ReturnType<typeof chargerIntervention>>) => ({
    colonnes: [{ titre: "Désignation", largeur: 45 }, { titre: "Qté", largeur: 10, align: "right" as const }, { titre: "Prix unitaire", largeur: 20, align: "right" as const }, { titre: "Montant", largeur: 25, align: "right" as const }],
    lignes: [
      ...i.details.map((d) => [d.type === "PARTICULIER" ? `${d.designation} (prix négocié)` : d.designation, String(d.quantite), fcfa(d.prixUnitaire), fcfa(d.montant)]),
      ...(i.fraisDeplacement ? [["Frais de déplacement", "1", fcfa(i.fraisDeplacement), fcfa(i.fraisDeplacement)]] : []),
    ],
  });

  app.get("/api/documents/ticket-intervention/:id", { preHandler: requirePerm("documents.generer", "interventions.voir_siennes") }, async (req, rep) => {
    const i = await chargerIntervention(req, (req.params as { id: string }).id);
    return envoyerPDF(req, rep, {
      titre: "Ticket d'intervention mobile", numero: i.numero, date: i.dateDemande, format: "A5",
      blocs: [{ titre: "Client & lieu", lignes: [["Client", nomClient(i.client)], ["Téléphone", i.client.telephone], ["Quartier", i.quartier ?? "—"], ["Adresse", i.adresse ?? "—"], ["Repère", i.pointRepere ?? "—"]] },
        { titre: "Intervention", lignes: [["Agent", i.agent ? `${i.agent.prenom} ${i.agent.nom}` : "—"], ["Tricycle", i.tricycle?.nom ?? "—"], ["Début", dateFr(i.heureDebut, true)], ["Fin", dateFr(i.heureFin, true)], ["Statut", lib(i.statut)], ["Linge remis", i.lingeRemis ? "Oui" : "Non"]] }],
      tableau: lignesIntervention(i),
      totaux: [...(i.remise ? [["Réduction", "- " + fcfa(i.remise)] as [string, string]] : []), ["Total", fcfa(i.montantTotal), true], ["Payé", fcfa(i.montantPaye)], ["Reste à payer", fcfa(i.montantTotal - i.montantPaye)]],
      notes: ["L'eau et le linge sont fournis par le client.", ...(i.observationsAgent ? [`Observations : ${i.observationsAgent}`] : [])],
      signatures: ["Le client", "L'agent"],
    }, "ticket_intervention", "intervention", i.id);
  });

  app.get("/api/documents/facture/intervention/:id", { preHandler: docs }, async (req, rep) => {
    const i = await chargerIntervention(req, (req.params as { id: string }).id);
    return envoyerPDF(req, rep, {
      titre: "Facture – Lavage à domicile", numero: i.numero.replace("INT", "FAC-INT"), date: new Date(),
      blocs: [{ titre: "Client", lignes: [["Nom", nomClient(i.client)], ["Code", i.client.code], ["Téléphone", i.client.telephone], ["Adresse", [i.quartier, i.adresse].filter(Boolean).join(", ")]] },
        { titre: "Intervention", lignes: [["N°", i.numero], ["Réalisée le", dateFr(i.dateRealisation)], ["Agent", i.agent ? `${i.agent.prenom} ${i.agent.nom}` : "—"]] }],
      tableau: lignesIntervention(i),
      totaux: [...(i.remise ? [["Réduction", "- " + fcfa(i.remise)] as [string, string]] : []), ["Total", fcfa(i.montantTotal), true], ["Payé", fcfa(i.montantPaye)], ["Reste dû", fcfa(i.montantTotal - i.montantPaye)]],
      signatures: ["Le client", "La Direction"],
    }, "facture", "intervention", i.id);
  });

  // ── Devis
  app.get("/api/documents/devis/:id", { preHandler: requirePerm("devis.gerer") }, async (req, rep) => {
    const d = await prisma.devis.findUnique({ where: { id: (req.params as { id: string }).id }, include: { client: true } });
    if (!d) throw notFound();
    const lignes = d.lignes as { designation: string; quantite: number; prixUnitaire: number; montant: number }[];
    return envoyerPDF(req, rep, {
      titre: "Devis", numero: d.numero, date: d.date,
      blocs: [{ titre: "Client", lignes: [["Nom", nomClient(d.client)], ["Téléphone", d.client.telephone], ["Adresse", [d.client.quartier, d.client.adresse].filter(Boolean).join(", ")]] },
        { titre: "Objet", lignes: [["Objet", d.objet], ["Activité", lib(d.activite)], ["Validité", `${d.validiteJours} jours`]] }],
      tableau: { colonnes: [{ titre: "Désignation", largeur: 45 }, { titre: "Qté", largeur: 10, align: "right" }, { titre: "Prix unitaire", largeur: 20, align: "right" }, { titre: "Montant", largeur: 25, align: "right" }],
        lignes: lignes.map((l) => [l.designation, nb(l.quantite), fcfa(l.prixUnitaire), fcfa(l.montant)]) },
      totaux: [["Total du devis", fcfa(d.montantTotal), true]],
      notes: [d.observations ?? "", "Devis gratuit. Prix en FCFA."].filter(Boolean),
      signatures: ["Bon pour accord (client)", "La Direction"],
    }, "devis", "devis", d.id);
  });

  // ── État de caisse
  app.get("/api/documents/etat-caisse/:id", { preHandler: requirePerm("caisse.voir") }, async (req, rep) => {
    const e = await etatCaisse((req.params as { id: string }).id);
    const c = e.caisse;
    return envoyerPDF(req, rep, {
      titre: "État de caisse", numero: c.numero, date: c.dateCloture ?? new Date(),
      blocs: [{ titre: "Session", lignes: [["Ouverture", dateFr(c.dateOuverture, true)], ["Clôture", dateFr(c.dateCloture, true)], ["Statut", c.statut === "OUVERTE" ? "Ouverte" : "Clôturée"], ["Clôturée par", c.cloturePar ?? "—"]] },
        { titre: "Récapitulatif par mode", lignes: Object.entries(e.parMode).filter(([, v]) => v.encaissements || v.decaissements).map(([k, v]) => [lib(k), `+${fcfa(v.encaissements)} / -${fcfa(v.decaissements)}`] as [string, string]) }],
      tableau: { colonnes: [{ titre: "Date", largeur: 16 }, { titre: "Libellé", largeur: 44 }, { titre: "Mode", largeur: 14 }, { titre: "Entrée", largeur: 13, align: "right" }, { titre: "Sortie", largeur: 13, align: "right" }],
        lignes: e.mouvements.map((m) => [dateFr(m.date, true), m.libelle, lib(m.mode), m.type === "ENCAISSEMENT" ? fcfa(m.montant) : "", m.type === "DECAISSEMENT" ? fcfa(m.montant) : ""]) },
      totaux: [["Solde d'ouverture", fcfa(c.soldeOuverture)], ["Solde théorique (espèces)", fcfa(e.soldeTheorique), true], ...(c.soldeReel !== null ? [["Solde réel compté", fcfa(c.soldeReel)] as [string, string], ["Écart", fcfa(c.ecart)] as [string, string]] : [])],
      notes: [c.observations ?? ""].filter(Boolean),
      signatures: ["Le caissier", "Le responsable"],
    }, "etat_caisse", "caisse", c.id);
  });

  // ── Rapport financier
  app.get("/api/documents/rapport-financier", { preHandler: requirePerm("finances.rapports") }, async (req, rep) => {
    const per = periode(req.query as { debut?: string; fin?: string }, 30);
    const s = await syntheseFinanciere(per.debut, per.fin);
    return envoyerPDF(req, rep, {
      titre: `Rapport financier du ${dateFr(s.periode.debut)} au ${dateFr(s.periode.fin)}`, date: new Date(),
      blocs: [
        { titre: "Synthèse", lignes: [["Chiffre d'affaires", fcfa(s.chiffreAffaires.total)], ["Encaissements", fcfa(s.encaissements.total)], ["Dépenses", fcfa(s.depenses.total)], ["Trésorerie (enc. - dép.)", fcfa(s.tresorerie)], ["Coût d'achat marchandises", fcfa(s.coutAchatMarchandisesVendues)], ["Résultat estimé", fcfa(s.resultatEstime)]] },
        { titre: "Activité", lignes: [["Interventions réalisées", String(s.nombres.interventions)], ["Commandes au siège", String(s.nombres.commandes)], ["Ventes", String(s.nombres.ventes)]] },
      ],
      tableaux: [
        { titre: "Chiffre d'affaires par catégorie", colonnes: [{ titre: "Catégorie", largeur: 60 }, { titre: "Montant", largeur: 40, align: "right" }], lignes: Object.entries(s.chiffreAffaires.parCategorie).map(([k, v]) => [lib(k), fcfa(v)]) },
        { titre: "Rentabilité par activité", colonnes: [{ titre: "Activité", largeur: 28 }, { titre: "CA", largeur: 18, align: "right" }, { titre: "Coût d'achat", largeur: 18, align: "right" }, { titre: "Dépenses", largeur: 18, align: "right" }, { titre: "Résultat", largeur: 18, align: "right" }],
          lignes: [["Laverie mobile", fcfa(s.rentabilite.mobile.ca), "—", fcfa(s.rentabilite.mobile.depenses), fcfa(s.rentabilite.mobile.resultat)],
            ["Laverie & pressing (siège)", fcfa(s.rentabilite.siege.ca), "—", fcfa(s.rentabilite.siege.depenses), fcfa(s.rentabilite.siege.resultat)],
            ["Commerce", fcfa(s.rentabilite.commerce.ca), fcfa(s.rentabilite.commerce.coutAchat), fcfa(s.rentabilite.commerce.depenses), fcfa(s.rentabilite.commerce.resultat)],
            ["Charges communes non réparties", "", "", fcfa(s.rentabilite.chargesCommunes), "- " + fcfa(s.rentabilite.chargesCommunes)]] },
        { titre: "Dépenses par catégorie", colonnes: [{ titre: "Catégorie", largeur: 60 }, { titre: "Montant", largeur: 40, align: "right" }], lignes: Object.entries(s.depenses.parCategorie).map(([k, v]) => [lib(k), fcfa(v)]) },
        { titre: "Encaissements par mode de paiement", colonnes: [{ titre: "Mode", largeur: 60 }, { titre: "Montant", largeur: 40, align: "right" }], lignes: Object.entries(s.encaissements.parMode).map(([k, v]) => [lib(k), fcfa(v)]) },
      ],
      notes: ["Chiffre d'affaires : prestations réalisées et ventes validées, payées ou non. Encaissements : sommes réellement reçues.",
        "Résultat estimé = CA - coût d'achat des marchandises vendues - dépenses (hors achats de marchandises). Indicateur de gestion, non validé selon le SYSCOHADA."],
    }, "rapport_financier", "rapport", null);
  });

  // ── Exports Excel
  app.get("/api/exports/:type", async (req, rep) => {
    const { type } = req.params as { type: string };
    const q = req.query as { debut?: string; fin?: string };
    const per = periode(q, 365);
    const need = (p: string) => { if (!has(req, p)) throw forbidden(); };
    switch (type) {
      case "clients": {
        need("clients.voir");
        const l = await prisma.client.findMany({ where: { supprimeLe: null }, orderBy: { nom: "asc" } });
        return envoyerExcel(req, rep, [{ nom: "Clients", titre: "Fichier clients", colonnes: [{ titre: "Code", cle: "code", largeur: 12 }, { titre: "Nom", cle: "nom", largeur: 20 }, { titre: "Prénom", cle: "prenom" }, { titre: "Téléphone", cle: "telephone", largeur: 16 }, { titre: "Quartier", cle: "quartier" }, { titre: "Adresse", cle: "adresse", largeur: 30 }, { titre: "Point de repère", cle: "pointRepere", largeur: 25 }, { titre: "Inscription", cle: "dateInscription", format: "date" }], lignes: l }], "clients");
      }
      case "interventions": {
        need("interventions.voir_toutes");
        const l = await prisma.interventionMobile.findMany({ where: { dateDemande: { gte: per.debut, lt: per.fin } }, include: { client: true, agent: true }, orderBy: { dateDemande: "asc" } });
        return envoyerExcel(req, rep, [{ nom: "Interventions", titre: "Interventions mobiles", totaux: ["montantTotal", "montantPaye", "nbVetementsOrdinaires"], colonnes: [{ titre: "N°", cle: "numero", largeur: 18 }, { titre: "Date", cle: "dateDemande", format: "date" }, { titre: "Client", cle: "client", largeur: 22 }, { titre: "Téléphone", cle: "tel" }, { titre: "Quartier", cle: "quartier" }, { titre: "Agent", cle: "agent", largeur: 20 }, { titre: "Statut", cle: "statut", largeur: 20 }, { titre: "Vêtements ord.", cle: "nbVetementsOrdinaires", largeur: 12 }, { titre: "Textiles part.", cle: "nbTextilesParticuliers", largeur: 12 }, { titre: "Total", cle: "montantTotal", format: "fcfa" }, { titre: "Payé", cle: "montantPaye", format: "fcfa" }],
          lignes: l.map((i) => ({ ...i, client: nomClient(i.client), tel: i.client.telephone, agent: i.agent ? `${i.agent.prenom} ${i.agent.nom}` : "", statut: lib(i.statut) })) }], "interventions");
      }
      case "commandes": {
        need("commandes.voir");
        const l = await prisma.commandeLaverie.findMany({ where: { dateDepot: { gte: per.debut, lt: per.fin } }, include: { client: true }, orderBy: { dateDepot: "asc" } });
        return envoyerExcel(req, rep, [{ nom: "Commandes", titre: "Commandes laverie & pressing", totaux: ["montantTotal", "montantPaye"], colonnes: [{ titre: "N°", cle: "numero", largeur: 18 }, { titre: "Ticket", cle: "ticket" }, { titre: "Dépôt", cle: "dateDepot", format: "date" }, { titre: "Client", cle: "client", largeur: 22 }, { titre: "Statut", cle: "statut" }, { titre: "Retrait prévu", cle: "datePrevueRetrait", format: "date" }, { titre: "Total", cle: "montantTotal", format: "fcfa" }, { titre: "Payé", cle: "montantPaye", format: "fcfa" }],
          lignes: l.map((c) => ({ ...c, client: nomClient(c.client), statut: lib(c.statut) })) }], "commandes");
      }
      case "ventes": {
        need("ventes.voir");
        const l = await prisma.vente.findMany({ where: { date: { gte: per.debut, lt: per.fin } }, include: { client: true }, orderBy: { date: "asc" } });
        return envoyerExcel(req, rep, [{ nom: "Ventes", titre: "Ventes de produits et matériels", totaux: ["montantTotal", "montantPaye"], colonnes: [{ titre: "N°", cle: "numero", largeur: 18 }, { titre: "Date", cle: "date", format: "date" }, { titre: "Client", cle: "client", largeur: 22 }, { titre: "Statut", cle: "statut" }, { titre: "Total", cle: "montantTotal", format: "fcfa" }, { titre: "Payé", cle: "montantPaye", format: "fcfa" }],
          lignes: l.map((v) => ({ ...v, client: nomClient(v.client), statut: v.statut === "VALIDEE" ? "Validée" : "Annulée" })) }], "ventes");
      }
      case "paiements": {
        need("caisse.voir");
        const l = await prisma.paiement.findMany({ where: { date: { gte: per.debut, lt: per.fin }, annule: false }, include: { client: true }, orderBy: { date: "asc" } });
        return envoyerExcel(req, rep, [{ nom: "Encaissements", titre: "Encaissements", totaux: ["montant"], colonnes: [{ titre: "Reçu", cle: "numeroRecu", largeur: 18 }, { titre: "Date", cle: "date", format: "date" }, { titre: "Client", cle: "client", largeur: 22 }, { titre: "Activité", cle: "activite", largeur: 24 }, { titre: "Catégorie", cle: "categorie", largeur: 22 }, { titre: "Mode", cle: "mode" }, { titre: "Montant", cle: "montant", format: "fcfa" }],
          lignes: l.map((p) => ({ ...p, client: nomClient(p.client), activite: lib(p.activite), categorie: lib(p.categorieRecette), mode: lib(p.mode) })) }], "encaissements");
      }
      case "depenses": {
        need("depenses.voir");
        const l = await prisma.depense.findMany({ where: { date: { gte: per.debut, lt: per.fin }, annule: false }, orderBy: { date: "asc" } });
        return envoyerExcel(req, rep, [{ nom: "Dépenses", titre: "Dépenses", totaux: ["montant"], colonnes: [{ titre: "N°", cle: "numero", largeur: 18 }, { titre: "Date", cle: "date", format: "date" }, { titre: "Catégorie", cle: "categorie", largeur: 22 }, { titre: "Activité", cle: "activite", largeur: 22 }, { titre: "Bénéficiaire", cle: "beneficiaire", largeur: 20 }, { titre: "Description", cle: "description", largeur: 30 }, { titre: "Mode", cle: "mode" }, { titre: "Montant", cle: "montant", format: "fcfa" }],
          lignes: l.map((d) => ({ ...d, categorie: lib(d.categorie), activite: lib(d.activite), mode: lib(d.mode) })) }], "depenses");
      }
      case "stocks": {
        need("produits.voir");
        const l = await prisma.produit.findMany({ include: { categorie: true }, orderBy: { nom: "asc" } });
        const voirCout = has(req, "produits.gerer") || has(req, "finances.rapports");
        return envoyerExcel(req, rep, [{ nom: "Stocks", titre: "État des stocks", totaux: voirCout ? ["valeurAchat"] : [], colonnes: [{ titre: "Référence", cle: "reference" }, { titre: "Produit", cle: "nom", largeur: 28 }, { titre: "Catégorie", cle: "cat" }, { titre: "Type de stock", cle: "type", largeur: 20 }, { titre: "Unité", cle: "unite", largeur: 10 }, { titre: "Stock", cle: "stockActuel", largeur: 10 }, { titre: "Seuil d'alerte", cle: "seuilAlerte", largeur: 10 }, { titre: "Prix de vente", cle: "prixVente", format: "fcfa" }, ...(voirCout ? [{ titre: "Prix d'achat", cle: "prixAchat", format: "fcfa" as const }, { titre: "Valeur (achat)", cle: "valeurAchat", format: "fcfa" as const }] : [])],
          lignes: l.map((p) => ({ ...p, cat: p.categorie?.nom ?? "", type: p.typeStock === "VENTE" ? "Destiné à la vente" : "Consommation interne", valeurAchat: Math.round(p.prixAchat * p.stockActuel) })) }], "stocks");
      }
      case "rapport-financier": {
        need("finances.rapports");
        const s = await syntheseFinanciere(per.debut, per.fin);
        return envoyerExcel(req, rep, [
          { nom: "Synthèse", titre: `Synthèse ${s.periode.debut} au ${s.periode.fin}`, colonnes: [{ titre: "Indicateur", cle: "k", largeur: 40 }, { titre: "Montant", cle: "v", format: "fcfa", largeur: 20 }], lignes: [
            { k: "Chiffre d'affaires total", v: s.chiffreAffaires.total }, { k: "  dont laverie mobile", v: s.chiffreAffaires.mobile }, { k: "  dont siège (laverie + repassage)", v: s.chiffreAffaires.siege }, { k: "  dont commerce", v: s.chiffreAffaires.commerce }, { k: "  dont autres recettes", v: s.chiffreAffaires.autres },
            { k: "Encaissements", v: s.encaissements.total }, { k: "Dépenses", v: s.depenses.total }, { k: "Trésorerie (encaissements - dépenses)", v: s.tresorerie }, { k: "Coût d'achat des marchandises vendues", v: s.coutAchatMarchandisesVendues }, { k: "Résultat estimé", v: s.resultatEstime },
            { k: "Résultat laverie mobile", v: s.rentabilite.mobile.resultat }, { k: "Résultat siège", v: s.rentabilite.siege.resultat }, { k: "Résultat commerce", v: s.rentabilite.commerce.resultat }, { k: "Charges communes", v: s.rentabilite.chargesCommunes }] },
          { nom: "Journalier", titre: "Évolution journalière", totaux: ["mobile", "siege", "commerce", "autres", "encaissements", "depenses"], colonnes: [{ titre: "Date", cle: "date", largeur: 12 }, { titre: "CA mobile", cle: "mobile", format: "fcfa" }, { titre: "CA siège", cle: "siege", format: "fcfa" }, { titre: "CA commerce", cle: "commerce", format: "fcfa" }, { titre: "Autres", cle: "autres", format: "fcfa" }, { titre: "Encaissements", cle: "encaissements", format: "fcfa" }, { titre: "Dépenses", cle: "depenses", format: "fcfa" }], lignes: s.serieJournaliere },
        ], "rapport-financier");
      }
      default: throw notFound("Export inconnu");
    }
  });
}

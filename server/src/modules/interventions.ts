import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { prisma, type Prisma, type Tx } from "../db.ts";
import { parse, optStr, periode, pageQuery, skipTake, MODES } from "../lib/util.ts";
import { badRequest, forbidden, notFound } from "../lib/errors.ts";
import { audit } from "../lib/audit.ts";
import { requirePerm, has } from "../plugins/auth.ts";
import { nextNumero } from "../lib/numbering.ts";
import { lireParametres } from "../lib/parametres.ts";
import { enregistrerPaiement } from "../services/paiements.ts";
import { clientBody } from "./clients.ts";
import { conflict } from "../lib/errors.ts";

export const STATUTS_INTERVENTION = [
  "NOUVELLE_DEMANDE", "A_CONFIRMER", "CONFIRMEE", "AGENT_AFFECTE", "EN_DEPLACEMENT", "ARRIVE_CHEZ_CLIENT",
  "LAVAGE_EN_COURS", "LAVAGE_TERMINE", "PAIEMENT_EFFECTUE", "CLOTUREE", "ANNULEE",
] as const;
type Statut = (typeof STATUTS_INTERVENTION)[number];
const rang = (s: Statut) => STATUTS_INTERVENTION.indexOf(s);
export const STATUTS_REALISES: Statut[] = ["LAVAGE_TERMINE", "PAIEMENT_EFFECTUE", "CLOTUREE"];
const STATUTS_AGENT: Statut[] = ["EN_DEPLACEMENT", "ARRIVE_CHEZ_CLIENT", "LAVAGE_EN_COURS", "LAVAGE_TERMINE"];

export interface LigneParticuliere { designation: string; quantite: number; prixUnitaire: number; tarifId?: string | null }

/** Calcul du montant d'une intervention mobile (fonction pure, testée). */
export function calculerIntervention(i: {
  nbOrdinaires: number; prixOrdinaire: number; particuliers: LigneParticuliere[]; fraisDeplacement: number; remise: number;
}) {
  if (i.nbOrdinaires < 0 || !Number.isInteger(i.nbOrdinaires)) throw badRequest("Nombre de vêtements invalide");
  const montantOrdinaire = i.nbOrdinaires * i.prixOrdinaire;
  const lignes = i.particuliers.map((l) => {
    if (l.quantite <= 0 || !Number.isInteger(l.quantite)) throw badRequest(`Quantité invalide pour « ${l.designation} »`);
    if (l.prixUnitaire < 0 || !Number.isInteger(l.prixUnitaire)) throw badRequest(`Prix négocié invalide pour « ${l.designation} »`);
    return { ...l, montant: l.quantite * l.prixUnitaire };
  });
  const montantParticulier = lignes.reduce((s, l) => s + l.montant, 0);
  const sousTotal = montantOrdinaire + montantParticulier + i.fraisDeplacement;
  if (i.remise < 0 || i.remise > sousTotal) throw badRequest("La réduction ne peut pas dépasser le montant de l'intervention");
  return {
    montantOrdinaire, montantParticulier, lignes,
    nbTextilesParticuliers: lignes.reduce((s, l) => s + l.quantite, 0),
    montantTotal: sousTotal - i.remise,
  };
}

function peutVoir(req: FastifyRequest, it: { agentId: string | null }) {
  if (has(req, "interventions.voir_toutes")) return true;
  return has(req, "interventions.voir_siennes") && !!req.user.employeId && it.agentId === req.user.employeId;
}

async function charger(req: FastifyRequest, id: string, tx: Tx | typeof prisma = prisma) {
  const it = await tx.interventionMobile.findUnique({ where: { id } });
  if (!it) throw notFound("Intervention introuvable");
  if (!peutVoir(req, it)) throw forbidden("Cette intervention ne vous est pas attribuée");
  return it;
}

async function log(tx: Tx, interventionId: string, statut: Statut, req: FastifyRequest, commentaire?: string | null) {
  await tx.statutInterventionLog.create({ data: { interventionId, statut, commentaire: commentaire ?? null, utilisateurId: req.user.id } });
}

const createBody = z.object({
  clientId: z.string().uuid().optional(),
  nouveauClient: clientBody.optional(),
  quartier: optStr, adresse: optStr, pointRepere: optStr,
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  dateSouhaitee: z.coerce.date().optional().nullable(),
  nbVetementsEstime: z.coerce.number().int().min(0).optional().nullable(),
  observations: optStr,
  agentId: z.string().uuid().optional().nullable(),
  tricycleId: z.string().uuid().optional().nullable(),
  statut: z.enum(["NOUVELLE_DEMANDE", "A_CONFIRMER", "CONFIRMEE"]).default("NOUVELLE_DEMANDE"),
});

const include = {
  client: true,
  agent: { select: { id: true, code: true, nom: true, prenom: true, telephone: true } },
  tricycle: { select: { id: true, code: true, nom: true } },
} as const;

export default async function interventionsRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);
  const voir = requirePerm("interventions.voir_toutes", "interventions.voir_siennes");

  app.get("/api/interventions", { preHandler: voir }, async (req) => {
    const q = req.query as { statut?: string; agentId?: string; debut?: string; fin?: string; enCours?: string };
    const p = parse(pageQuery, req.query);
    const where: Prisma.InterventionMobileWhereInput = {};
    if (!has(req, "interventions.voir_toutes")) where.agentId = req.user.employeId ?? "__aucun__";
    else if (q.agentId) where.agentId = q.agentId;
    if (q.statut) where.statut = { in: q.statut.split(",") as Statut[] };
    if (q.enCours) where.statut = { notIn: ["CLOTUREE", "ANNULEE"] };
    if (q.debut || q.fin) { const per = periode(q); where.dateDemande = { gte: per.debut, lt: per.fin }; }
    if (p.q) where.OR = [
      { numero: { contains: p.q, mode: "insensitive" } },
      { client: { nom: { contains: p.q, mode: "insensitive" } } },
      { client: { telephone: { contains: p.q.replace(/\s/g, "") } } },
      { quartier: { contains: p.q, mode: "insensitive" } },
    ];
    const [total, items] = await Promise.all([
      prisma.interventionMobile.count({ where }),
      prisma.interventionMobile.findMany({ where, include, orderBy: { dateDemande: "desc" }, ...skipTake(p) }),
    ]);
    return { total, items };
  });

  app.get("/api/interventions/:id", { preHandler: voir }, async (req) => {
    const { id } = req.params as { id: string };
    await charger(req, id);
    return prisma.interventionMobile.findUnique({
      where: { id },
      include: {
        ...include, details: true, historique: { orderBy: { date: "asc" } },
        paiements: { orderBy: { date: "asc" } }, positions: { orderBy: { horodatage: "desc" }, take: 20 },
      },
    });
  });

  app.post("/api/interventions", { preHandler: requirePerm("interventions.gerer") }, async (req) => {
    const b = parse(createBody, req.body);
    const params = await lireParametres();
    const it = await prisma.$transaction(async (tx) => {
      let clientId = b.clientId;
      if (!clientId) {
        if (!b.nouveauClient) throw badRequest("Sélectionner un client ou en créer un");
        const exist = await tx.client.findUnique({ where: { telephone: b.nouveauClient.telephone } });
        if (exist) throw conflict(`Ce numéro appartient déjà au client ${exist.nom} (${exist.code}). Sélectionnez-le.`);
        const code = (await nextNumero(tx, "CLI")).replace(/^CLI-\d{4}-/, "CLI-");
        clientId = (await tx.client.create({ data: { ...b.nouveauClient, code } })).id;
      }
      const client = await tx.client.findUniqueOrThrow({ where: { id: clientId } });
      const statut: Statut = b.agentId ? "AGENT_AFFECTE" : b.statut;
      const it = await tx.interventionMobile.create({
        data: {
          numero: await nextNumero(tx, "INT"), clientId,
          quartier: b.quartier ?? client.quartier, adresse: b.adresse ?? client.adresse, pointRepere: b.pointRepere ?? client.pointRepere,
          latitude: b.latitude ?? client.latitude, longitude: b.longitude ?? client.longitude,
          dateSouhaitee: b.dateSouhaitee, nbVetementsEstime: b.nbVetementsEstime, observations: b.observations,
          agentId: b.agentId || null, tricycleId: b.tricycleId || null, statut,
          prixUnitaireOrdinaire: params.mobile.prixVetementOrdinaire,
          fraisDeplacement: params.mobile.fraisDeplacementActifs ? params.mobile.fraisDeplacementDefaut : 0,
          creeParId: req.user.id,
        },
      });
      await log(tx, it.id, statut, req, "Demande enregistrée");
      await audit(req, "CREATION", "intervention", it.id, { numero: it.numero }, tx);
      return it;
    });
    return prisma.interventionMobile.findUnique({ where: { id: it.id }, include });
  });

  app.put("/api/interventions/:id", { preHandler: requirePerm("interventions.gerer") }, async (req) => {
    const { id } = req.params as { id: string };
    const b = parse(createBody.omit({ clientId: true, nouveauClient: true, statut: true }).partial(), req.body);
    const it0 = await charger(req, id);
    if (["CLOTUREE", "ANNULEE"].includes(it0.statut)) throw badRequest("Intervention clôturée ou annulée : modification impossible");
    return prisma.$transaction(async (tx) => {
      const data: Prisma.InterventionMobileUncheckedUpdateInput = { ...b };
      if (b.agentId && rang(it0.statut) < rang("AGENT_AFFECTE")) {
        data.statut = "AGENT_AFFECTE";
        await log(tx, id, "AGENT_AFFECTE", req, "Agent affecté");
      }
      const it = await tx.interventionMobile.update({ where: { id }, data, include });
      await audit(req, "MODIFICATION", "intervention", id, b, tx);
      return it;
    });
  });

  app.post("/api/interventions/:id/statut", { preHandler: requirePerm("interventions.gerer", "interventions.rapport") }, async (req) => {
    const { id } = req.params as { id: string };
    const b = parse(z.object({ statut: z.enum(STATUTS_INTERVENTION), commentaire: optStr }), req.body);
    const it = await charger(req, id);
    const gestionnaire = has(req, "interventions.gerer");
    if (["CLOTUREE", "ANNULEE"].includes(it.statut)) throw badRequest("Intervention déjà clôturée ou annulée");
    if (b.statut === "ANNULEE" || b.statut === "CLOTUREE" || b.statut === "PAIEMENT_EFFECTUE")
      throw badRequest("Utilisez l'action dédiée (annulation, clôture ou paiement)");
    if (!gestionnaire) {
      if (!STATUTS_AGENT.includes(b.statut)) throw forbidden("Statut réservé au responsable");
      if (rang(b.statut) < rang(it.statut)) throw badRequest("Retour en arrière non autorisé");
    }
    if (b.statut === "AGENT_AFFECTE" && !it.agentId) throw badRequest("Affectez d'abord un agent");
    if (rang(b.statut) >= rang("EN_DEPLACEMENT") && !it.agentId) throw badRequest("Aucun agent affecté à cette intervention");
    const data: Prisma.InterventionMobileUpdateInput = { statut: b.statut };
    if (b.statut === "LAVAGE_EN_COURS" && !it.heureDebut) data.heureDebut = new Date();
    if (b.statut === "LAVAGE_TERMINE") { if (!it.heureFin) data.heureFin = new Date(); if (!it.dateRealisation) data.dateRealisation = new Date(); }
    return prisma.$transaction(async (tx) => {
      const r = await tx.interventionMobile.update({ where: { id }, data });
      await log(tx, id, b.statut, req, b.commentaire);
      return r;
    });
  });

  // ── Compte rendu de l'agent (quantités réelles, textiles particuliers, paiement)
  const crBody = z.object({
    nbVetementsOrdinaires: z.coerce.number().int().min(0),
    particuliers: z.array(z.object({
      designation: z.string().trim().min(1), quantite: z.coerce.number().int().positive(),
      prixUnitaire: z.coerce.number().int().min(0), tarifId: z.string().uuid().optional().nullable(),
    })).default([]),
    fraisDeplacement: z.coerce.number().int().min(0).optional(),
    remise: z.coerce.number().int().min(0).default(0),
    motifRemise: optStr,
    heureDebut: z.coerce.date().optional().nullable(),
    heureFin: z.coerce.date().optional().nullable(),
    observationsAgent: optStr,
    lingeRemis: z.boolean().default(false),
    paiement: z.object({ montant: z.coerce.number().int().positive(), mode: z.enum(MODES), reference: optStr }).optional().nullable(),
  });

  app.post("/api/interventions/:id/compte-rendu", { preHandler: requirePerm("interventions.rapport") }, async (req) => {
    const { id } = req.params as { id: string };
    const b = parse(crBody, req.body);
    const params = await lireParametres();
    return prisma.$transaction(async (tx) => {
      const it = await charger(req, id, tx);
      if (["CLOTUREE", "ANNULEE"].includes(it.statut)) throw badRequest("Intervention clôturée ou annulée");
      if (!it.agentId) throw badRequest("Aucun agent affecté");
      if (b.remise > 0 && !has(req, "interventions.remise")) throw forbidden("Réduction non autorisée pour votre profil");
      if (b.heureDebut && b.heureFin && b.heureFin < b.heureDebut) throw badRequest("L'heure de fin précède l'heure de début");
      const frais = params.mobile.fraisDeplacementActifs ? (b.fraisDeplacement ?? it.fraisDeplacement) : 0;
      const calc = calculerIntervention({
        nbOrdinaires: b.nbVetementsOrdinaires, prixOrdinaire: it.prixUnitaireOrdinaire,
        particuliers: b.particuliers, fraisDeplacement: frais, remise: b.remise,
      });
      if (calc.montantTotal < it.montantPaye) throw badRequest(`Montant total (${calc.montantTotal}) inférieur au montant déjà payé (${it.montantPaye})`);
      await tx.detailIntervention.deleteMany({ where: { interventionId: id } });
      const lignes = [
        ...(b.nbVetementsOrdinaires > 0 ? [{
          interventionId: id, type: "ORDINAIRE" as const, designation: "Vêtements ordinaires",
          quantite: b.nbVetementsOrdinaires, prixUnitaire: it.prixUnitaireOrdinaire, montant: calc.montantOrdinaire,
        }] : []),
        ...calc.lignes.map((l) => ({
          interventionId: id, type: "PARTICULIER" as const, designation: l.designation, quantite: l.quantite,
          prixUnitaire: l.prixUnitaire, montant: l.montant, tarifId: l.tarifId || null,
        })),
      ];
      if (lignes.length) await tx.detailIntervention.createMany({ data: lignes });
      const nouveauStatut: Statut = rang(it.statut) < rang("LAVAGE_TERMINE") ? "LAVAGE_TERMINE" : it.statut;
      let montantPaye = it.montantPaye;
      if (b.paiement) {
        if (montantPaye + b.paiement.montant > calc.montantTotal) throw badRequest("Le paiement dépasse le reste à payer");
        await enregistrerPaiement(tx, req, {
          clientId: it.clientId, interventionId: id, activite: "MOBILE", categorieRecette: "LAVAGE_MOBILE",
          montant: b.paiement.montant, mode: b.paiement.mode, reference: b.paiement.reference, libelle: `Intervention ${it.numero}`,
        });
        montantPaye += b.paiement.montant;
      }
      const statutFinal: Statut = montantPaye >= calc.montantTotal && calc.montantTotal > 0 && rang(nouveauStatut) < rang("PAIEMENT_EFFECTUE")
        ? "PAIEMENT_EFFECTUE" : nouveauStatut;
      const r = await tx.interventionMobile.update({
        where: { id },
        data: {
          nbVetementsOrdinaires: b.nbVetementsOrdinaires, nbTextilesParticuliers: calc.nbTextilesParticuliers,
          montantOrdinaire: calc.montantOrdinaire, montantParticulier: calc.montantParticulier,
          fraisDeplacement: frais, remise: b.remise, motifRemise: b.motifRemise, montantTotal: calc.montantTotal,
          montantPaye, heureDebut: b.heureDebut ?? it.heureDebut ?? undefined, heureFin: b.heureFin ?? it.heureFin ?? new Date(),
          dateRealisation: it.dateRealisation ?? b.heureFin ?? new Date(),
          observationsAgent: b.observationsAgent, lingeRemis: b.lingeRemis, statut: statutFinal,
        },
      });
      if (statutFinal !== it.statut) await log(tx, id, statutFinal, req, "Compte rendu saisi");
      await audit(req, "COMPTE_RENDU", "intervention", id, { total: calc.montantTotal, paye: montantPaye }, tx);
      return r;
    });
  });

  app.post("/api/interventions/:id/paiements", { preHandler: requirePerm("paiements.encaisser") }, async (req) => {
    const { id } = req.params as { id: string };
    const b = parse(z.object({ montant: z.coerce.number().int().positive(), mode: z.enum(MODES), reference: optStr }), req.body);
    return prisma.$transaction(async (tx) => {
      const it = await charger(req, id, tx);
      if (it.statut === "ANNULEE") throw badRequest("Intervention annulée");
      if (!STATUTS_REALISES.includes(it.statut as Statut)) throw badRequest("Le compte rendu (montant réel) doit être saisi avant l'encaissement");
      if (it.montantPaye + b.montant > it.montantTotal) throw badRequest(`Reste à payer : ${it.montantTotal - it.montantPaye} FCFA`);
      const p = await enregistrerPaiement(tx, req, {
        clientId: it.clientId, interventionId: id, activite: "MOBILE", categorieRecette: "LAVAGE_MOBILE",
        montant: b.montant, mode: b.mode, reference: b.reference, libelle: `Intervention ${it.numero}`,
      });
      const montantPaye = it.montantPaye + b.montant;
      const statut: Statut = montantPaye >= it.montantTotal && it.statut === "LAVAGE_TERMINE" ? "PAIEMENT_EFFECTUE" : it.statut;
      await tx.interventionMobile.update({ where: { id }, data: { montantPaye, statut } });
      if (statut !== it.statut) await log(tx, id, statut, req, `Paiement ${p.numeroRecu}`);
      return p;
    });
  });

  app.post("/api/interventions/:id/cloturer", { preHandler: requirePerm("interventions.gerer") }, async (req) => {
    const { id } = req.params as { id: string };
    const b = parse(z.object({ avecSolde: z.boolean().default(false), commentaire: optStr }), req.body ?? {});
    return prisma.$transaction(async (tx) => {
      const it = await charger(req, id, tx);
      if (!STATUTS_REALISES.includes(it.statut as Statut) || it.statut === "CLOTUREE") throw badRequest("Seule une intervention réalisée (compte rendu saisi) peut être clôturée");
      if (!it.lingeRemis) throw badRequest("La remise du linge au client n'a pas été confirmée");
      if (it.montantPaye < it.montantTotal && !b.avecSolde) throw badRequest(`Reste à payer ${it.montantTotal - it.montantPaye} FCFA. Encaissez ou clôturez « avec solde dû ».`);
      const r = await tx.interventionMobile.update({ where: { id }, data: { statut: "CLOTUREE" } });
      await log(tx, id, "CLOTUREE", req, b.commentaire ?? (it.montantPaye < it.montantTotal ? "Clôturée avec solde dû" : null));
      if (it.agentId) {
        const agent = await tx.employe.findUnique({ where: { id: it.agentId } });
        if (agent && agent.tauxCommission > 0 && it.montantTotal > 0) {
          await tx.commission.create({
            data: { employeId: agent.id, interventionId: id, base: it.montantTotal, taux: agent.tauxCommission, montant: Math.round(it.montantTotal * agent.tauxCommission / 100) },
          });
        }
      }
      await audit(req, "CLOTURE", "intervention", id, null, tx);
      return r;
    });
  });

  app.post("/api/interventions/:id/annuler", { preHandler: requirePerm("interventions.gerer") }, async (req) => {
    const { id } = req.params as { id: string };
    const b = parse(z.object({ motif: z.string().trim().min(3, "Motif obligatoire") }), req.body);
    return prisma.$transaction(async (tx) => {
      const it = await charger(req, id, tx);
      if (["CLOTUREE", "ANNULEE"].includes(it.statut)) throw badRequest("Intervention déjà clôturée ou annulée");
      const nbPaie = await tx.paiement.count({ where: { interventionId: id, annule: false } });
      if (nbPaie) throw badRequest("Des paiements existent : annulez-les d'abord depuis la caisse");
      const r = await tx.interventionMobile.update({ where: { id }, data: { statut: "ANNULEE" } });
      await log(tx, id, "ANNULEE", req, b.motif);
      await audit(req, "ANNULATION", "intervention", id, b, tx);
      return r;
    });
  });
}

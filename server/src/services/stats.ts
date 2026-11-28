import { prisma } from "../db.ts";
import { ymd } from "../lib/util.ts";

const REALISES = ["LAVAGE_TERMINE", "PAIEMENT_EFFECTUE", "CLOTUREE"] as const;

/**
 * Définitions (affichées dans les rapports) :
 *  - Chiffre d'affaires (CA) : valeur des prestations réalisées / commandes déposées / ventes validées, payées ou non.
 *      Mobile : interventions réalisées (date de réalisation). Siège : commandes non annulées (date de dépôt).
 *      Commerce : ventes validées (date de vente).
 *  - Encaissements : paiements réellement reçus (non annulés) + recettes diverses.
 *  - Trésorerie : encaissements − dépenses payées sur la période.
 *  - Résultat estimé : CA − coût d'achat des marchandises vendues − dépenses (hors « achat de marchandises »,
 *      déjà pris en compte via le coût d'achat). Ce n'est pas un résultat comptable SYSCOHADA.
 */
export async function syntheseFinanciere(debut: Date, fin: Date) {
  const [interventions, commandes, ventes, paiements, depenses, autres] = await Promise.all([
    prisma.interventionMobile.findMany({
      where: { statut: { in: [...REALISES] }, dateRealisation: { gte: debut, lt: fin } },
      select: { montantTotal: true, dateRealisation: true, agentId: true, quartier: true, nbVetementsOrdinaires: true },
    }),
    prisma.commandeLaverie.findMany({
      where: { statut: { not: "ANNULE" }, dateDepot: { gte: debut, lt: fin } },
      select: { montantTotal: true, remise: true, dateDepot: true, details: { select: { montant: true, quantite: true, prestation: { select: { categorieRecette: true, libelle: true } } } } },
    }),
    prisma.vente.findMany({
      where: { statut: "VALIDEE", date: { gte: debut, lt: fin } },
      select: { montantTotal: true, coutAchat: true, date: true, remise: true, details: { select: { montant: true, produit: { select: { nature: true } } } } },
    }),
    prisma.paiement.findMany({ where: { annule: false, date: { gte: debut, lt: fin } }, select: { montant: true, activite: true, categorieRecette: true, mode: true, date: true } }),
    prisma.depense.findMany({ where: { annule: false, date: { gte: debut, lt: fin } }, select: { montant: true, activite: true, categorie: true, date: true } }),
    prisma.autreRecette.findMany({ where: { annule: false, date: { gte: debut, lt: fin } }, select: { montant: true, activite: true, date: true, mode: true } }),
  ]);

  const ca = { LAVAGE_MOBILE: 0, LAVERIE_FIXE: 0, REPASSAGE: 0, COMMERCE_PRODUITS: 0, VENTE_MATERIELS: 0, AUTRES: 0 };
  const jour: Record<string, { date: string; mobile: number; siege: number; commerce: number; autres: number; depenses: number; encaissements: number }> = {};
  const J = (d: Date) => (jour[ymd(d)] ??= { date: ymd(d), mobile: 0, siege: 0, commerce: 0, autres: 0, depenses: 0, encaissements: 0 });
  for (let d = new Date(debut); d < fin; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) J(d);

  for (const i of interventions) { ca.LAVAGE_MOBILE += i.montantTotal; J(i.dateRealisation!).mobile += i.montantTotal; }
  for (const c of commandes) {
    const rep = c.details.filter((d) => d.prestation.categorieRecette === "REPASSAGE").reduce((s, d) => s + d.montant, 0);
    const repNet = Math.min(rep, c.montantTotal);
    ca.REPASSAGE += repNet; ca.LAVERIE_FIXE += c.montantTotal - repNet;
    J(c.dateDepot).siege += c.montantTotal;
  }
  let coutAchatVendu = 0;
  for (const v of ventes) {
    const brut = v.details.reduce((s, d) => s + d.montant, 0) || 1;
    const mat = v.details.filter((d) => d.produit.nature === "MATERIEL").reduce((s, d) => s + d.montant, 0);
    const matNet = Math.round((mat / brut) * v.montantTotal);
    ca.VENTE_MATERIELS += matNet; ca.COMMERCE_PRODUITS += v.montantTotal - matNet;
    coutAchatVendu += v.coutAchat;
    J(v.date).commerce += v.montantTotal;
  }
  for (const a of autres) { ca.AUTRES += a.montant; J(a.date).autres += a.montant; }

  const caMobile = ca.LAVAGE_MOBILE, caSiege = ca.LAVERIE_FIXE + ca.REPASSAGE, caCommerce = ca.COMMERCE_PRODUITS + ca.VENTE_MATERIELS;
  const caTotal = caMobile + caSiege + caCommerce + ca.AUTRES;

  const enc = { MOBILE: 0, SIEGE: 0, COMMERCE: 0, GENERAL: 0 } as Record<string, number>;
  const encParMode: Record<string, number> = {};
  const encParCategorie: Record<string, number> = {};
  for (const p of paiements) {
    enc[p.activite] += p.montant; encParMode[p.mode] = (encParMode[p.mode] ?? 0) + p.montant;
    encParCategorie[p.categorieRecette] = (encParCategorie[p.categorieRecette] ?? 0) + p.montant;
    J(p.date).encaissements += p.montant;
  }
  for (const a of autres) {
    enc[a.activite] += a.montant; encParMode[a.mode] = (encParMode[a.mode] ?? 0) + a.montant;
    encParCategorie.AUTRES = (encParCategorie.AUTRES ?? 0) + a.montant; J(a.date).encaissements += a.montant;
  }
  const encaissementsTotal = Object.values(enc).reduce((s, x) => s + x, 0);

  const dep = { MOBILE: 0, SIEGE: 0, COMMERCE: 0, GENERAL: 0 } as Record<string, number>;
  const depHorsAchats = { MOBILE: 0, SIEGE: 0, COMMERCE: 0, GENERAL: 0 } as Record<string, number>;
  const depParCategorie: Record<string, number> = {};
  for (const d of depenses) {
    dep[d.activite] += d.montant;
    if (d.categorie !== "ACHAT_MARCHANDISES") depHorsAchats[d.activite] += d.montant;
    depParCategorie[d.categorie] = (depParCategorie[d.categorie] ?? 0) + d.montant;
    J(d.date).depenses += d.montant;
  }
  const depensesTotal = Object.values(dep).reduce((s, x) => s + x, 0);
  const depensesHorsAchats = Object.values(depHorsAchats).reduce((s, x) => s + x, 0);

  return {
    periode: { debut: ymd(debut), fin: ymd(new Date(fin.getTime() - 1)) },
    chiffreAffaires: { total: caTotal, mobile: caMobile, siege: caSiege, commerce: caCommerce, autres: ca.AUTRES, parCategorie: ca },
    encaissements: { total: encaissementsTotal, parActivite: enc, parMode: encParMode, parCategorie: encParCategorie },
    depenses: { total: depensesTotal, parActivite: dep, parCategorie: depParCategorie },
    coutAchatMarchandisesVendues: coutAchatVendu,
    tresorerie: encaissementsTotal - depensesTotal,
    resultatEstime: caTotal - coutAchatVendu - depensesHorsAchats,
    rentabilite: {
      mobile: { ca: caMobile, depenses: depHorsAchats.MOBILE, resultat: caMobile - depHorsAchats.MOBILE },
      siege: { ca: caSiege, depenses: depHorsAchats.SIEGE, resultat: caSiege - depHorsAchats.SIEGE },
      commerce: { ca: caCommerce, coutAchat: coutAchatVendu, depenses: depHorsAchats.COMMERCE, resultat: caCommerce - coutAchatVendu - depHorsAchats.COMMERCE },
      chargesCommunes: depHorsAchats.GENERAL,
    },
    serieJournaliere: Object.values(jour).sort((a, b) => a.date.localeCompare(b.date)),
    nombres: { interventions: interventions.length, commandes: commandes.length, ventes: ventes.length },
  };
}

export async function indicateursOperationnels(debut: Date, fin: Date) {
  const [nbClients, agentsActifs, tricyclesOp, tricyclesTotal, cmdAttente, cmdPretes, cmdLivrees, intEnCours, intTerminees,
    produits, parAgent, parZone, prestSiege, mobileArticles, reclOuvertes] = await Promise.all([
    prisma.client.count({ where: { supprimeLe: null } }),
    prisma.employe.count({ where: { statut: "ACTIF", supprimeLe: null } }),
    prisma.tricycle.count({ where: { etat: "OPERATIONNEL", supprimeLe: null } }),
    prisma.tricycle.count({ where: { supprimeLe: null } }),
    prisma.commandeLaverie.count({ where: { statut: { notIn: ["PRET", "LIVRE", "ANNULE"] } } }),
    prisma.commandeLaverie.count({ where: { statut: "PRET" } }),
    prisma.commandeLaverie.count({ where: { statut: "LIVRE", dateRemise: { gte: debut, lt: fin } } }),
    prisma.interventionMobile.count({ where: { statut: { notIn: ["CLOTUREE", "ANNULEE", "LAVAGE_TERMINE", "PAIEMENT_EFFECTUE"] } } }),
    prisma.interventionMobile.count({ where: { statut: { in: [...REALISES] }, dateRealisation: { gte: debut, lt: fin } } }),
    prisma.produit.findMany({ where: { actif: true }, select: { id: true, nom: true, stockActuel: true, seuilAlerte: true, unite: true, typeStock: true } }),
    prisma.interventionMobile.groupBy({ by: ["agentId"], where: { statut: { in: [...REALISES] }, dateRealisation: { gte: debut, lt: fin } }, _count: true, _sum: { montantTotal: true } }),
    prisma.interventionMobile.groupBy({ by: ["quartier"], where: { statut: { not: "ANNULEE" }, dateDemande: { gte: debut, lt: fin } }, _count: true }),
    prisma.detailCommande.groupBy({ by: ["prestationId"], where: { commande: { statut: { not: "ANNULE" }, dateDepot: { gte: debut, lt: fin } } }, _sum: { quantite: true, montant: true } }),
    prisma.interventionMobile.aggregate({ where: { statut: { in: [...REALISES] }, dateRealisation: { gte: debut, lt: fin } }, _sum: { nbVetementsOrdinaires: true, nbTextilesParticuliers: true } }),
    prisma.reclamation.count({ where: { statut: { in: ["OUVERTE", "EN_COURS"] } } }),
  ]);
  const agents = await prisma.employe.findMany({ where: { id: { in: parAgent.map((a) => a.agentId!).filter(Boolean) } }, select: { id: true, nom: true, prenom: true } });
  const prests = await prisma.prestation.findMany({ where: { id: { in: prestSiege.map((p) => p.prestationId) } }, select: { id: true, libelle: true } });
  const alertes = produits.filter((p) => p.stockActuel <= p.seuilAlerte);
  return {
    nbClients, agentsActifs, tricyclesOperationnels: tricyclesOp, tricyclesTotal,
    commandesEnAttente: cmdAttente, commandesPretes: cmdPretes, commandesLivrees: cmdLivrees,
    interventionsEnCours: intEnCours, interventionsTerminees: intTerminees, reclamationsOuvertes: reclOuvertes,
    stocksAReapprovisionner: alertes,
    performanceAgents: parAgent.map((a) => {
      const e = agents.find((x) => x.id === a.agentId);
      return { agent: e ? `${e.prenom} ${e.nom}` : "Non affecté", interventions: a._count, recettes: a._sum.montantTotal ?? 0 };
    }).sort((a, b) => b.interventions - a.interventions),
    interventionsParZone: parZone.map((z) => ({ zone: z.quartier ?? "Non renseigné", nombre: z._count })).sort((a, b) => b.nombre - a.nombre).slice(0, 12),
    prestationsDemandees: [
      { prestation: "Lavage mobile – vêtements ordinaires", quantite: mobileArticles._sum.nbVetementsOrdinaires ?? 0 },
      { prestation: "Lavage mobile – textiles particuliers", quantite: mobileArticles._sum.nbTextilesParticuliers ?? 0 },
      ...prestSiege.map((p) => ({ prestation: prests.find((x) => x.id === p.prestationId)?.libelle ?? "?", quantite: p._sum.quantite ?? 0 })),
    ].filter((p) => p.quantite > 0).sort((a, b) => b.quantite - a.quantite),
  };
}

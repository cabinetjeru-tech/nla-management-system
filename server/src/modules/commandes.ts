import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { prisma, type Prisma, type Tx } from "../db.ts";
import { parse, optStr, periode, pageQuery, skipTake, MODES } from "../lib/util.ts";
import { badRequest, conflict, notFound } from "../lib/errors.ts";
import { audit } from "../lib/audit.ts";
import { requirePerm, has } from "../plugins/auth.ts";
import { nextNumero, codeTicket } from "../lib/numbering.ts";
import { lireParametres } from "../lib/parametres.ts";
import { enregistrerPaiement, type CatRecette } from "../services/paiements.ts";
import { clientBody } from "./clients.ts";

export const ETAPES = ["RECEPTION", "TRI", "LAVAGE", "SECHAGE", "REPASSAGE", "PLIAGE", "CONTROLE_QUALITE", "PREPARATION", "REMISE_CLIENT"] as const;
type Etape = (typeof ETAPES)[number];
const STATUT_PAR_ETAPE: Partial<Record<Etape, string>> = {
  RECEPTION: "RECU", TRI: "EN_ATTENTE", LAVAGE: "EN_LAVAGE", SECHAGE: "EN_SECHAGE", REPASSAGE: "EN_REPASSAGE",
  PLIAGE: "EN_PLIAGE", PREPARATION: "PRET", REMISE_CLIENT: "LIVRE",
};

const ligneBody = z.object({
  prestationId: z.string().uuid(),
  tarifId: z.string().uuid().optional().nullable(),
  article: z.string().trim().min(1),
  quantite: z.coerce.number().int().positive(),
  prixUnitaire: z.coerce.number().int().min(0).optional().nullable(),
  observations: optStr,
});

/** Détermine les prix ligne par ligne à partir du catalogue (le prix catalogue fait foi). */
export async function tarifierLignes(db: Tx | typeof prisma, lignes: z.infer<typeof ligneBody>[]) {
  const out = [];
  for (const l of lignes) {
    const prest = await db.prestation.findUnique({ where: { id: l.prestationId } });
    if (!prest || !prest.actif || prest.activite !== "SIEGE") throw badRequest(`Prestation invalide pour « ${l.article} »`);
    let prix: number | null = null;
    if (l.tarifId) {
      const t = await db.tarif.findUnique({ where: { id: l.tarifId } });
      if (!t || t.prestationId !== prest.id || !t.actif) throw badRequest(`Tarif invalide pour « ${l.article} »`);
      if (!t.surDevis && t.prixUnitaire !== null) prix = t.prixUnitaire;
    }
    if (prix === null) {
      if (l.prixUnitaire === null || l.prixUnitaire === undefined)
        throw badRequest(`Aucun tarif défini pour « ${l.article} » (${prest.libelle}) : saisir le prix convenu`);
      prix = l.prixUnitaire;
    }
    out.push({ ...l, prixUnitaire: prix, montant: prix * l.quantite, categorie: prest.categorieRecette });
  }
  return out;
}

export const categorieCommande = (cats: string[]): CatRecette =>
  cats.length > 0 && cats.every((c) => c === "REPASSAGE") ? "REPASSAGE" : "LAVERIE_FIXE";

const include = {
  client: true,
  agent: { select: { id: true, code: true, nom: true, prenom: true } },
} as const;

export default async function commandesRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  app.get("/api/commandes", { preHandler: requirePerm("commandes.voir") }, async (req) => {
    const q = req.query as { statut?: string; debut?: string; fin?: string; enCours?: string };
    const p = parse(pageQuery, req.query);
    const where: Prisma.CommandeLaverieWhereInput = {};
    if (q.statut) where.statut = { in: q.statut.split(",") as never };
    if (q.enCours) where.statut = { notIn: ["LIVRE", "ANNULE"] };
    if (q.debut || q.fin) { const per = periode(q); where.dateDepot = { gte: per.debut, lt: per.fin }; }
    if (p.q) where.OR = [
      { numero: { contains: p.q, mode: "insensitive" } }, { ticket: { equals: p.q.toUpperCase() } },
      { client: { nom: { contains: p.q, mode: "insensitive" } } }, { client: { telephone: { contains: p.q.replace(/\s/g, "") } } },
    ];
    const [total, items] = await Promise.all([
      prisma.commandeLaverie.count({ where }),
      prisma.commandeLaverie.findMany({ where, include: { ...include, _count: { select: { details: true } } }, orderBy: { dateDepot: "desc" }, ...skipTake(p) }),
    ]);
    return { total, items };
  });

  const detail = (where: Prisma.CommandeLaverieWhereUniqueInput) => prisma.commandeLaverie.findUnique({
    where,
    include: {
      ...include, details: { include: { prestation: { select: { libelle: true, code: true } } } },
      etapes: { orderBy: { date: "asc" }, include: { agent: { select: { nom: true, prenom: true } } } },
      paiements: { orderBy: { date: "asc" } },
    },
  });

  app.get("/api/commandes/:id", { preHandler: requirePerm("commandes.voir") }, async (req) => {
    const c = await detail({ id: (req.params as { id: string }).id });
    if (!c) throw notFound("Commande introuvable");
    return c;
  });

  app.get("/api/commandes/ticket/:ticket", { preHandler: requirePerm("commandes.voir") }, async (req) => {
    const t = (req.params as { ticket: string }).ticket.trim().toUpperCase();
    const c = (await detail({ ticket: t })) ?? (await detail({ numero: t }));
    if (!c) throw notFound("Aucune commande pour ce ticket");
    return c;
  });

  const createBody = z.object({
    clientId: z.string().uuid().optional(),
    nouveauClient: clientBody.optional(),
    lignes: z.array(ligneBody).min(1, "Au moins un article"),
    remise: z.coerce.number().int().min(0).default(0),
    datePrevueRetrait: z.coerce.date().optional().nullable(),
    agentId: z.string().uuid().optional().nullable(),
    observations: optStr,
    acompte: z.object({ montant: z.coerce.number().int().positive(), mode: z.enum(MODES), reference: optStr }).optional().nullable(),
  });

  app.post("/api/commandes", { preHandler: requirePerm("commandes.gerer") }, async (req) => {
    const b = parse(createBody, req.body);
    const params = await lireParametres();
    const id = await prisma.$transaction(async (tx) => {
      let clientId = b.clientId;
      if (!clientId) {
        if (!b.nouveauClient) throw badRequest("Sélectionner un client ou en créer un");
        const exist = await tx.client.findUnique({ where: { telephone: b.nouveauClient.telephone } });
        if (exist) throw conflict(`Ce numéro appartient déjà au client ${exist.nom} (${exist.code}). Sélectionnez-le.`);
        const code = (await nextNumero(tx, "CLI")).replace(/^CLI-\d{4}-/, "CLI-");
        clientId = (await tx.client.create({ data: { ...b.nouveauClient, code } })).id;
      }
      const lignes = await tarifierLignes(tx, b.lignes);
      const brut = lignes.reduce((s, l) => s + l.montant, 0);
      if (b.remise > brut) throw badRequest("La remise dépasse le montant de la commande");
      if (b.remise > 0 && !has(req, "interventions.remise") && !has(req, "tarifs.gerer")) throw badRequest("Remise non autorisée pour votre profil");
      const total = brut - b.remise;
      if (b.acompte && b.acompte.montant > total) throw badRequest("L'acompte dépasse le montant de la commande");
      let ticket = codeTicket();
      while (await tx.commandeLaverie.findUnique({ where: { ticket } })) ticket = codeTicket();
      const retrait = b.datePrevueRetrait ?? new Date(Date.now() + params.siege.delaiRetraitJours * 86400000);
      const c = await tx.commandeLaverie.create({
        data: {
          numero: await nextNumero(tx, "CMD"), ticket, clientId, datePrevueRetrait: retrait, agentId: b.agentId || null,
          montantBrut: brut, remise: b.remise, montantTotal: total, observations: b.observations, creeParId: req.user.id,
          details: { create: lignes.map((l) => ({ prestationId: l.prestationId, tarifId: l.tarifId || null, article: l.article, quantite: l.quantite, prixUnitaire: l.prixUnitaire, montant: l.montant, observations: l.observations })) },
          etapes: { create: { etape: "RECEPTION", utilisateurId: req.user.id, agentId: b.agentId || null, commentaire: "Dépôt du linge" } },
        },
      });
      if (b.acompte) {
        await enregistrerPaiement(tx, req, {
          clientId, commandeId: c.id, activite: "SIEGE", categorieRecette: categorieCommande(lignes.map((l) => l.categorie)),
          montant: b.acompte.montant, mode: b.acompte.mode, reference: b.acompte.reference, libelle: `Acompte commande ${c.numero}`,
        });
        await tx.commandeLaverie.update({ where: { id: c.id }, data: { montantPaye: b.acompte.montant } });
      }
      await audit(req, "CREATION", "commande", c.id, { numero: c.numero, total }, tx);
      return c.id;
    });
    return detail({ id });
  });

  app.post("/api/commandes/:id/etape", { preHandler: requirePerm("commandes.suivi") }, async (req) => {
    const { id } = req.params as { id: string };
    const b = parse(z.object({ etape: z.enum(ETAPES), agentId: z.string().uuid().optional().nullable(), commentaire: optStr, avecSolde: z.boolean().default(false) }), req.body);
    return prisma.$transaction(async (tx) => {
      const c = await tx.commandeLaverie.findUnique({ where: { id } });
      if (!c) throw notFound();
      if (["LIVRE", "ANNULE"].includes(c.statut)) throw badRequest("Commande déjà remise ou annulée");
      const data: Prisma.CommandeLaverieUncheckedUpdateInput = {};
      if (b.etape === "REMISE_CLIENT") {
        if (c.montantPaye < c.montantTotal) {
          if (!b.avecSolde) throw badRequest(`Reste à payer ${c.montantTotal - c.montantPaye} FCFA avant la remise au client`);
          if (!has(req, "commandes.gerer")) throw badRequest("Remise avec solde dû réservée au responsable");
        }
        data.dateRemise = new Date();
      }
      const st = STATUT_PAR_ETAPE[b.etape];
      if (st) data.statut = st as never;
      await tx.etapeTraitement.create({ data: { commandeId: id, etape: b.etape, agentId: b.agentId || null, utilisateurId: req.user.id, commentaire: b.commentaire } });
      const r = await tx.commandeLaverie.update({ where: { id }, data });
      await audit(req, "ETAPE_" + b.etape, "commande", id, { commentaire: b.commentaire }, tx);
      return r;
    });
  });

  app.put("/api/commandes/:id", { preHandler: requirePerm("commandes.gerer") }, async (req) => {
    const { id } = req.params as { id: string };
    const b = parse(z.object({ datePrevueRetrait: z.coerce.date().optional().nullable(), agentId: z.string().uuid().optional().nullable(), observations: optStr }).partial(), req.body);
    const r = await prisma.commandeLaverie.update({ where: { id }, data: b });
    await audit(req, "MODIFICATION", "commande", id, b);
    return r;
  });

  app.post("/api/commandes/:id/paiements", { preHandler: requirePerm("paiements.encaisser") }, async (req: FastifyRequest) => {
    const { id } = req.params as { id: string };
    const b = parse(z.object({ montant: z.coerce.number().int().positive(), mode: z.enum(MODES), reference: optStr }), req.body);
    return prisma.$transaction(async (tx) => {
      const c = await tx.commandeLaverie.findUnique({ where: { id }, include: { details: { include: { prestation: true } } } });
      if (!c) throw notFound();
      if (c.statut === "ANNULE") throw badRequest("Commande annulée");
      if (c.montantPaye + b.montant > c.montantTotal) throw badRequest(`Reste à payer : ${c.montantTotal - c.montantPaye} FCFA`);
      const p = await enregistrerPaiement(tx, req, {
        clientId: c.clientId, commandeId: id, activite: "SIEGE",
        categorieRecette: categorieCommande(c.details.map((d) => d.prestation.categorieRecette)),
        montant: b.montant, mode: b.mode, reference: b.reference, libelle: `Commande ${c.numero}`,
      });
      await tx.commandeLaverie.update({ where: { id }, data: { montantPaye: { increment: b.montant } } });
      return p;
    });
  });

  app.post("/api/commandes/:id/annuler", { preHandler: requirePerm("commandes.gerer") }, async (req) => {
    const { id } = req.params as { id: string };
    const b = parse(z.object({ motif: z.string().trim().min(3, "Motif obligatoire") }), req.body);
    return prisma.$transaction(async (tx) => {
      const c = await tx.commandeLaverie.findUnique({ where: { id } });
      if (!c) throw notFound();
      if (["LIVRE", "ANNULE"].includes(c.statut)) throw badRequest("Commande déjà remise ou annulée");
      if (await tx.paiement.count({ where: { commandeId: id, annule: false } })) throw badRequest("Des paiements existent : annulez-les d'abord depuis la caisse");
      const r = await tx.commandeLaverie.update({ where: { id }, data: { statut: "ANNULE", observations: [c.observations, `Annulée : ${b.motif}`].filter(Boolean).join("\n") } });
      await audit(req, "ANNULATION", "commande", id, b, tx);
      return r;
    });
  });
}

import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma, type Prisma } from "../db.ts";
import { parse, optStr, periode, MODES } from "../lib/util.ts";
import { badRequest, notFound } from "../lib/errors.ts";
import { audit } from "../lib/audit.ts";
import { requirePerm } from "../plugins/auth.ts";
import { nextNumero } from "../lib/numbering.ts";
import { annulerPaiement, caisseOuverte } from "../services/paiements.ts";

export const CATEGORIES_DEPENSE = [
  "SALAIRES", "CARBURANT", "ENTRETIEN_TRICYCLES", "ENTRETIEN_MACHINES", "PRODUITS_LAVAGE", "ELECTRICITE", "EAU_SIEGE",
  "LOYER", "TELEPHONE", "TRANSPORT", "COMMUNICATION", "ACHAT_MARCHANDISES", "AUTRES",
] as const;

/** Solde théorique d'une caisse : ouverture + encaissements espèces − décaissements espèces */
export async function etatCaisse(caisseId: string) {
  const c = await prisma.caisse.findUnique({ where: { id: caisseId } });
  if (!c) throw notFound("Caisse introuvable");
  const mvts = await prisma.mouvementCaisse.findMany({ where: { caisseId }, orderBy: { date: "asc" } });
  const parMode: Record<string, { encaissements: number; decaissements: number }> = {};
  for (const m of MODES) parMode[m] = { encaissements: 0, decaissements: 0 };
  for (const m of mvts) {
    if (m.type === "ENCAISSEMENT") parMode[m.mode].encaissements += m.montant;
    else parMode[m.mode].decaissements += m.montant;
  }
  const especes = parMode.ESPECES;
  const soldeTheorique = c.soldeOuverture + especes.encaissements - especes.decaissements;
  return { caisse: c, mouvements: mvts, parMode, soldeTheorique };
}

export default async function financesRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  // ── Caisse
  app.get("/api/caisses", { preHandler: requirePerm("caisse.voir") }, async () =>
    prisma.caisse.findMany({ orderBy: { dateOuverture: "desc" }, take: 200 }));

  app.get("/api/caisses/courante", { preHandler: requirePerm("caisse.voir", "paiements.encaisser") }, async () => {
    const c = await prisma.caisse.findFirst({ where: { statut: "OUVERTE" }, orderBy: { dateOuverture: "desc" } });
    return c ? etatCaisse(c.id) : null;
  });

  app.get("/api/caisses/:id", { preHandler: requirePerm("caisse.voir") }, async (req) => etatCaisse((req.params as { id: string }).id));

  app.post("/api/caisses/ouvrir", { preHandler: requirePerm("caisse.gerer") }, async (req) => {
    const b = parse(z.object({ soldeOuverture: z.coerce.number().int().min(0), observations: optStr }), req.body);
    return prisma.$transaction(async (tx) => {
      if (await caisseOuverte(tx)) throw badRequest("Une caisse est déjà ouverte : clôturez-la d'abord");
      const c = await tx.caisse.create({ data: { numero: await nextNumero(tx, "CAI"), soldeOuverture: b.soldeOuverture, observations: b.observations, ouvertParId: req.user.id } });
      await audit(req, "OUVERTURE_CAISSE", "caisse", c.id, b, tx);
      return c;
    });
  });

  app.post("/api/caisses/:id/mouvements", { preHandler: requirePerm("caisse.gerer") }, async (req) => {
    const { id } = req.params as { id: string };
    const b = parse(z.object({ type: z.enum(["ENCAISSEMENT", "DECAISSEMENT"]), montant: z.coerce.number().int().positive(), mode: z.enum(MODES).default("ESPECES"), libelle: z.string().trim().min(3) }), req.body);
    const c = await prisma.caisse.findUnique({ where: { id } });
    if (!c || c.statut !== "OUVERTE") throw badRequest("Caisse non ouverte");
    const m = await prisma.mouvementCaisse.create({ data: { ...b, caisseId: id, utilisateurId: req.user.id } });
    await audit(req, "MOUVEMENT_CAISSE", "caisse", id, b);
    return m;
  });

  app.post("/api/caisses/:id/cloturer", { preHandler: requirePerm("caisse.gerer") }, async (req) => {
    const { id } = req.params as { id: string };
    const b = parse(z.object({ soldeReel: z.coerce.number().int().min(0), observations: optStr }), req.body);
    const e = await etatCaisse(id);
    if (e.caisse.statut !== "OUVERTE") throw badRequest("Caisse déjà clôturée");
    const ecart = b.soldeReel - e.soldeTheorique;
    if (ecart !== 0 && !b.observations) throw badRequest(`Écart de ${ecart} FCFA : une observation est obligatoire`);
    const c = await prisma.caisse.update({
      where: { id },
      data: { statut: "CLOTUREE", dateCloture: new Date(), soldeTheorique: e.soldeTheorique, soldeReel: b.soldeReel, ecart, cloturePar: req.user.nomComplet, observations: [e.caisse.observations, b.observations].filter(Boolean).join("\n") || null },
    });
    await audit(req, "CLOTURE_CAISSE", "caisse", id, { soldeTheorique: e.soldeTheorique, soldeReel: b.soldeReel, ecart });
    return c;
  });

  // ── Paiements
  app.get("/api/paiements", { preHandler: requirePerm("caisse.voir", "finances.rapports") }, async (req) => {
    const q = req.query as { debut?: string; fin?: string; activite?: string };
    const per = periode(q, 30);
    return prisma.paiement.findMany({
      where: { date: { gte: per.debut, lt: per.fin }, ...(q.activite ? { activite: q.activite as never } : {}) },
      orderBy: { date: "desc" }, take: 2000,
      include: { client: { select: { nom: true, prenom: true } }, intervention: { select: { numero: true } }, commande: { select: { numero: true } }, vente: { select: { numero: true } } },
    });
  });

  app.get("/api/paiements/:id", { preHandler: requirePerm("paiements.encaisser", "caisse.voir") }, async (req) => {
    const p = await prisma.paiement.findUnique({ where: { id: (req.params as { id: string }).id }, include: { client: true } });
    if (!p) throw notFound();
    return p;
  });

  app.post("/api/paiements/:id/annuler", { preHandler: requirePerm("paiements.annuler") }, async (req) => {
    const { id } = req.params as { id: string };
    const b = parse(z.object({ motif: z.string().trim().min(3, "Motif obligatoire") }), req.body);
    await prisma.$transaction((tx) => annulerPaiement(tx, req, id, b.motif));
    return { ok: true };
  });

  // ── Dépenses
  const depBody = z.object({
    date: z.coerce.date().optional(),
    categorie: z.enum(CATEGORIES_DEPENSE),
    activite: z.enum(["MOBILE", "SIEGE", "COMMERCE", "GENERAL"]),
    montant: z.coerce.number().int().positive(),
    mode: z.enum(MODES),
    beneficiaire: optStr, description: optStr, justificatif: optStr,
    payeeParCaisse: z.boolean().default(false),
  });

  app.get("/api/depenses", { preHandler: requirePerm("depenses.voir") }, async (req) => {
    const q = req.query as { debut?: string; fin?: string; categorie?: string; activite?: string };
    const per = periode(q, 30);
    const where: Prisma.DepenseWhereInput = { date: { gte: per.debut, lt: per.fin } };
    if (q.categorie) where.categorie = q.categorie as never;
    if (q.activite) where.activite = q.activite as never;
    return prisma.depense.findMany({ where, orderBy: { date: "desc" }, take: 2000 });
  });

  app.post("/api/depenses", { preHandler: requirePerm("depenses.gerer") }, async (req) => {
    const b = parse(depBody, req.body);
    return prisma.$transaction(async (tx) => {
      let caisseId: string | null = null;
      if (b.payeeParCaisse) {
        const c = await caisseOuverte(tx);
        if (!c) throw badRequest("Aucune caisse ouverte pour payer cette dépense");
        caisseId = c.id;
      }
      const { payeeParCaisse, ...data } = b;
      void payeeParCaisse;
      const d = await tx.depense.create({ data: { ...data, numero: await nextNumero(tx, "DEP"), caisseId, saisiParId: req.user.id } });
      if (caisseId) await tx.mouvementCaisse.create({ data: { caisseId, type: "DECAISSEMENT", montant: b.montant, mode: b.mode, libelle: `Dépense ${d.numero} – ${b.description ?? b.categorie}`, depenseId: d.id, utilisateurId: req.user.id } });
      await audit(req, "CREATION", "depense", d.id, b, tx);
      return d;
    });
  });

  app.post("/api/depenses/:id/annuler", { preHandler: requirePerm("depenses.gerer") }, async (req) => {
    const { id } = req.params as { id: string };
    const b = parse(z.object({ motif: z.string().trim().min(3, "Motif obligatoire") }), req.body);
    return prisma.$transaction(async (tx) => {
      const d = await tx.depense.findUnique({ where: { id } });
      if (!d) throw notFound();
      if (d.annule) throw badRequest("Dépense déjà annulée");
      await tx.depense.update({ where: { id }, data: { annule: true, motifAnnulation: b.motif } });
      const c = await caisseOuverte(tx);
      if (d.caisseId && c) await tx.mouvementCaisse.create({ data: { caisseId: c.id, type: "ENCAISSEMENT", montant: d.montant, mode: d.mode, libelle: `Annulation dépense ${d.numero}`, depenseId: d.id, utilisateurId: req.user.id } });
      await audit(req, "ANNULATION", "depense", id, b, tx);
      return { ok: true };
    });
  });

  // ── Autres recettes
  app.get("/api/autres-recettes", { preHandler: requirePerm("depenses.voir", "finances.rapports") }, async (req) => {
    const per = periode(req.query as { debut?: string; fin?: string }, 30);
    return prisma.autreRecette.findMany({ where: { date: { gte: per.debut, lt: per.fin } }, orderBy: { date: "desc" } });
  });
  app.post("/api/autres-recettes", { preHandler: requirePerm("depenses.gerer") }, async (req) => {
    const b = parse(z.object({ date: z.coerce.date().optional(), activite: z.enum(["MOBILE", "SIEGE", "COMMERCE", "GENERAL"]), libelle: z.string().trim().min(3), montant: z.coerce.number().int().positive(), mode: z.enum(MODES) }), req.body);
    return prisma.$transaction(async (tx) => {
      const r = await tx.autreRecette.create({ data: { ...b, numero: await nextNumero(tx, "REC-DIV"), saisiParId: req.user.id } });
      const c = await caisseOuverte(tx);
      if (c) await tx.mouvementCaisse.create({ data: { caisseId: c.id, type: "ENCAISSEMENT", montant: b.montant, mode: b.mode, libelle: `Recette diverse ${r.numero} – ${b.libelle}`, utilisateurId: req.user.id } });
      await audit(req, "CREATION", "autre_recette", r.id, b, tx);
      return r;
    });
  });
}

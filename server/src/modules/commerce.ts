import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma, type Prisma } from "../db.ts";
import { parse, optStr, montant, periode, pageQuery, skipTake, MODES, round3 } from "../lib/util.ts";
import { badRequest, conflict, notFound } from "../lib/errors.ts";
import { audit } from "../lib/audit.ts";
import { requirePerm, has } from "../plugins/auth.ts";
import { nextNumero } from "../lib/numbering.ts";
import { mouvementStock } from "../services/stock.ts";
import { enregistrerPaiement, annulerPaiement } from "../services/paiements.ts";

const produitBody = z.object({
  reference: z.string().trim().toUpperCase().min(2),
  nom: z.string().trim().min(2),
  categorieId: z.string().uuid().optional().nullable(),
  typeStock: z.enum(["CONSOMMATION_INTERNE", "VENTE"]),
  nature: z.enum(["PRODUIT", "MATERIEL"]).default("PRODUIT"),
  unite: z.string().trim().min(1).default("unité"),
  prixAchat: montant.default(0), prixVente: montant.default(0),
  seuilAlerte: z.coerce.number().min(0).default(0),
  fournisseurId: z.string().uuid().optional().nullable(),
  actif: z.boolean().default(true),
});

export default async function commerceRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  // ── Catégories
  app.get("/api/categories-produits", { preHandler: requirePerm("produits.voir", "ventes.gerer") }, async () =>
    prisma.categorieProduit.findMany({ orderBy: { nom: "asc" }, include: { _count: { select: { produits: true } } } }));
  app.post("/api/categories-produits", { preHandler: requirePerm("produits.gerer") }, async (req) => {
    const b = parse(z.object({ nom: z.string().trim().min(2), description: optStr }), req.body);
    if (await prisma.categorieProduit.findUnique({ where: { nom: b.nom } })) throw conflict("Catégorie existante");
    return prisma.categorieProduit.create({ data: b });
  });

  // ── Fournisseurs
  app.get("/api/fournisseurs", { preHandler: requirePerm("produits.voir", "fournisseurs.gerer") }, async () =>
    prisma.fournisseur.findMany({ orderBy: { nom: "asc" }, include: { _count: { select: { produits: true } } } }));
  const fournBody = z.object({ nom: z.string().trim().min(2), telephone: optStr, adresse: optStr, email: optStr, observations: optStr, actif: z.boolean().default(true) });
  app.post("/api/fournisseurs", { preHandler: requirePerm("fournisseurs.gerer") }, async (req) => {
    const b = parse(fournBody, req.body);
    const f = await prisma.$transaction(async (tx) => tx.fournisseur.create({ data: { ...b, code: (await nextNumero(tx, "FRN")).replace(/^FRN-\d{4}-/, "FRN-") } }));
    await audit(req, "CREATION", "fournisseur", f.id, b);
    return f;
  });
  app.put("/api/fournisseurs/:id", { preHandler: requirePerm("fournisseurs.gerer") }, async (req) => {
    const { id } = req.params as { id: string };
    const b = parse(fournBody.partial(), req.body);
    await audit(req, "MODIFICATION", "fournisseur", id, b);
    return prisma.fournisseur.update({ where: { id }, data: b });
  });
  app.get("/api/fournisseurs/:id", { preHandler: requirePerm("produits.voir", "fournisseurs.gerer") }, async (req) => {
    const { id } = req.params as { id: string };
    const f = await prisma.fournisseur.findUnique({
      where: { id },
      include: { produits: true, mouvements: { orderBy: { date: "desc" }, take: 100, include: { produit: { select: { nom: true, unite: true } } } } },
    });
    if (!f) throw notFound();
    return f;
  });

  // ── Produits
  app.get("/api/produits", { preHandler: requirePerm("produits.voir", "ventes.gerer") }, async (req) => {
    const q = req.query as { typeStock?: string; alerte?: string; q?: string; actifs?: string };
    const where: Prisma.ProduitWhereInput = {};
    if (q.typeStock) where.typeStock = q.typeStock as never;
    if (q.actifs) where.actif = true;
    if (q.q) where.OR = [{ nom: { contains: q.q, mode: "insensitive" } }, { reference: { contains: q.q, mode: "insensitive" } }];
    const list = await prisma.produit.findMany({ where, include: { categorie: true, fournisseur: { select: { id: true, nom: true } } }, orderBy: { nom: "asc" } });
    const res = list.map((p) => ({ ...p, enAlerte: p.actif && p.stockActuel <= p.seuilAlerte }));
    const canSeeCost = has(req, "produits.gerer") || has(req, "finances.rapports");
    const filtered = q.alerte ? res.filter((p) => p.enAlerte) : res;
    return canSeeCost ? filtered : filtered.map((p) => ({ ...p, prixAchat: null }));
  });

  app.post("/api/produits", { preHandler: requirePerm("produits.gerer") }, async (req) => {
    const b = parse(produitBody.extend({ stockInitial: z.coerce.number().min(0).default(0) }), req.body);
    if (await prisma.produit.findUnique({ where: { reference: b.reference } })) throw conflict("Référence déjà utilisée");
    const { stockInitial, ...data } = b;
    const p = await prisma.$transaction(async (tx) => {
      const p = await tx.produit.create({ data });
      if (stockInitial > 0) await mouvementStock(tx, { produitId: p.id, type: "INVENTAIRE", quantite: stockInitial, motif: "Stock initial", coutUnitaire: p.prixAchat, utilisateurId: req.user.id });
      return p;
    });
    await audit(req, "CREATION", "produit", p.id, b);
    return p;
  });

  app.put("/api/produits/:id", { preHandler: requirePerm("produits.gerer") }, async (req) => {
    const { id } = req.params as { id: string };
    const b = parse(produitBody.partial().omit({ reference: true }), req.body);
    const p = await prisma.produit.update({ where: { id }, data: b });
    await audit(req, "MODIFICATION", "produit", id, b);
    return p;
  });

  app.get("/api/produits/:id/mouvements", { preHandler: requirePerm("produits.voir") }, async (req) => {
    const { id } = req.params as { id: string };
    return prisma.mouvementStock.findMany({ where: { produitId: id }, orderBy: { date: "desc" }, take: 300, include: { fournisseur: { select: { nom: true } } } });
  });

  app.get("/api/mouvements-stock", { preHandler: requirePerm("produits.voir") }, async (req) => {
    const per = periode(req.query as { debut?: string; fin?: string }, 30);
    return prisma.mouvementStock.findMany({
      where: { date: { gte: per.debut, lt: per.fin } }, orderBy: { date: "desc" }, take: 1000,
      include: { produit: { select: { nom: true, reference: true, unite: true, typeStock: true } }, fournisseur: { select: { nom: true } } },
    });
  });

  /** Entrée, sortie, consommation interne, ajustement */
  app.post("/api/produits/:id/mouvements", { preHandler: requirePerm("stocks.gerer") }, async (req) => {
    const { id } = req.params as { id: string };
    const b = parse(z.object({
      type: z.enum(["ENTREE", "SORTIE", "CONSOMMATION", "AJUSTEMENT"]),
      quantite: z.coerce.number().refine((n) => n !== 0, "Quantité non nulle"),
      motif: optStr, coutUnitaire: z.coerce.number().int().min(0).optional().nullable(),
      fournisseurId: z.string().uuid().optional().nullable(),
      majPrixAchat: z.boolean().default(false),
    }), req.body);
    if (["SORTIE", "CONSOMMATION"].includes(b.type) && !b.motif) throw badRequest("Motif obligatoire pour une sortie");
    if (b.type === "AJUSTEMENT" && !b.motif) throw badRequest("Motif obligatoire pour un ajustement");
    const signe = b.type === "ENTREE" ? Math.abs(b.quantite) : b.type === "AJUSTEMENT" ? b.quantite : -Math.abs(b.quantite);
    const r = await prisma.$transaction(async (tx) => {
      const prod = await mouvementStock(tx, { produitId: id, type: b.type, quantite: signe, motif: b.motif, coutUnitaire: b.coutUnitaire, fournisseurId: b.fournisseurId, utilisateurId: req.user.id });
      if (b.type === "ENTREE" && b.majPrixAchat && b.coutUnitaire) await tx.produit.update({ where: { id }, data: { prixAchat: b.coutUnitaire } });
      await audit(req, "STOCK_" + b.type, "produit", id, b, tx);
      return prod;
    });
    return r;
  });

  /** Inventaire : saisie des quantités physiquement comptées */
  app.post("/api/inventaires", { preHandler: requirePerm("stocks.gerer") }, async (req) => {
    const b = parse(z.object({ lignes: z.array(z.object({ produitId: z.string().uuid(), quantiteComptee: z.coerce.number().min(0) })).min(1), motif: optStr }), req.body);
    return prisma.$transaction(async (tx) => {
      const ecarts = [];
      for (const l of b.lignes) {
        const p = await tx.produit.findUniqueOrThrow({ where: { id: l.produitId } });
        const diff = round3(l.quantiteComptee - p.stockActuel);
        if (diff !== 0) {
          await mouvementStock(tx, { produitId: p.id, type: "INVENTAIRE", quantite: diff, motif: b.motif ?? "Inventaire physique", utilisateurId: req.user.id });
          ecarts.push({ produit: p.nom, theorique: p.stockActuel, compte: l.quantiteComptee, ecart: diff });
        }
      }
      await audit(req, "INVENTAIRE", "stock", null, { ecarts }, tx);
      return { ecarts };
    });
  });

  // ── Ventes
  app.get("/api/ventes", { preHandler: requirePerm("ventes.voir") }, async (req) => {
    const q = req.query as { debut?: string; fin?: string };
    const p = parse(pageQuery, req.query);
    const where: Prisma.VenteWhereInput = {};
    if (q.debut || q.fin) { const per = periode(q); where.date = { gte: per.debut, lt: per.fin }; }
    if (p.q) where.OR = [{ numero: { contains: p.q, mode: "insensitive" } }, { client: { nom: { contains: p.q, mode: "insensitive" } } }];
    const [total, items] = await Promise.all([
      prisma.vente.count({ where }),
      prisma.vente.findMany({ where, include: { client: { select: { nom: true, prenom: true, telephone: true } }, _count: { select: { details: true } } }, orderBy: { date: "desc" }, ...skipTake(p) }),
    ]);
    return { total, items };
  });

  app.get("/api/ventes/:id", { preHandler: requirePerm("ventes.voir") }, async (req) => {
    const v = await prisma.vente.findUnique({ where: { id: (req.params as { id: string }).id }, include: { client: true, details: true, paiements: true } });
    if (!v) throw notFound();
    return v;
  });

  app.post("/api/ventes", { preHandler: requirePerm("ventes.gerer") }, async (req) => {
    const b = parse(z.object({
      clientId: z.string().uuid().optional().nullable(),
      lignes: z.array(z.object({ produitId: z.string().uuid(), quantite: z.coerce.number().positive(), remise: z.coerce.number().int().min(0).default(0) })).min(1),
      remise: z.coerce.number().int().min(0).default(0),
      paiement: z.object({ montant: z.coerce.number().int().positive(), mode: z.enum(MODES), reference: optStr }).optional().nullable(),
      observations: optStr,
    }), req.body);
    const id = await prisma.$transaction(async (tx) => {
      const lignes = [];
      for (const l of b.lignes) {
        const p = await tx.produit.findUnique({ where: { id: l.produitId } });
        if (!p || !p.actif) throw badRequest("Produit introuvable ou inactif");
        if (p.typeStock !== "VENTE") throw badRequest(`« ${p.nom} » est un produit de consommation interne, non destiné à la vente`);
        const brut = Math.round(p.prixVente * l.quantite);
        if (l.remise > brut) throw badRequest(`Remise excessive sur « ${p.nom} »`);
        lignes.push({ p, quantite: round3(l.quantite), remise: l.remise, montant: brut - l.remise });
      }
      const brut = lignes.reduce((s, l) => s + l.montant, 0);
      if (b.remise > brut) throw badRequest("Remise globale excessive");
      const total = brut - b.remise;
      if (b.paiement && b.paiement.montant > total) throw badRequest("Le paiement dépasse le montant de la vente");
      const v = await tx.vente.create({
        data: {
          numero: await nextNumero(tx, "VTE"), clientId: b.clientId || null, montantBrut: brut, remise: b.remise, montantTotal: total,
          coutAchat: lignes.reduce((s, l) => s + Math.round(l.p.prixAchat * l.quantite), 0), observations: b.observations, vendeurId: req.user.id,
          details: { create: lignes.map((l) => ({ produitId: l.p.id, designation: l.p.nom, quantite: l.quantite, prixUnitaire: l.p.prixVente, prixAchat: l.p.prixAchat, remise: l.remise, montant: l.montant })) },
        },
      });
      for (const l of lignes) await mouvementStock(tx, { produitId: l.p.id, type: "VENTE", quantite: -l.quantite, venteId: v.id, motif: `Vente ${v.numero}`, utilisateurId: req.user.id });
      if (b.paiement) {
        await enregistrerPaiement(tx, req, {
          clientId: b.clientId, venteId: v.id, activite: "COMMERCE",
          categorieRecette: lignes.every((l) => l.p.nature === "MATERIEL") ? "VENTE_MATERIELS" : "COMMERCE_PRODUITS",
          montant: b.paiement.montant, mode: b.paiement.mode, reference: b.paiement.reference, libelle: `Vente ${v.numero}`,
        });
        await tx.vente.update({ where: { id: v.id }, data: { montantPaye: b.paiement.montant } });
      }
      await audit(req, "CREATION", "vente", v.id, { numero: v.numero, total }, tx);
      return v.id;
    });
    return prisma.vente.findUnique({ where: { id }, include: { details: true, client: true, paiements: true } });
  });

  app.post("/api/ventes/:id/paiements", { preHandler: requirePerm("paiements.encaisser") }, async (req) => {
    const { id } = req.params as { id: string };
    const b = parse(z.object({ montant: z.coerce.number().int().positive(), mode: z.enum(MODES), reference: optStr }), req.body);
    return prisma.$transaction(async (tx) => {
      const v = await tx.vente.findUnique({ where: { id }, include: { details: { include: { produit: true } } } });
      if (!v) throw notFound();
      if (v.statut === "ANNULEE") throw badRequest("Vente annulée");
      if (v.montantPaye + b.montant > v.montantTotal) throw badRequest(`Reste à payer : ${v.montantTotal - v.montantPaye} FCFA`);
      const p = await enregistrerPaiement(tx, req, {
        clientId: v.clientId, venteId: id, activite: "COMMERCE",
        categorieRecette: v.details.every((d) => d.produit.nature === "MATERIEL") ? "VENTE_MATERIELS" : "COMMERCE_PRODUITS",
        montant: b.montant, mode: b.mode, reference: b.reference, libelle: `Vente ${v.numero}`,
      });
      await tx.vente.update({ where: { id }, data: { montantPaye: { increment: b.montant } } });
      return p;
    });
  });

  app.post("/api/ventes/:id/annuler", { preHandler: requirePerm("ventes.annuler") }, async (req) => {
    const { id } = req.params as { id: string };
    const b = parse(z.object({ motif: z.string().trim().min(3, "Motif obligatoire") }), req.body);
    return prisma.$transaction(async (tx) => {
      const v = await tx.vente.findUnique({ where: { id }, include: { details: true, paiements: { where: { annule: false } } } });
      if (!v) throw notFound();
      if (v.statut === "ANNULEE") throw badRequest("Vente déjà annulée");
      for (const p of v.paiements) await annulerPaiement(tx, req, p.id, `Annulation vente ${v.numero}`);
      for (const d of v.details) await mouvementStock(tx, { produitId: d.produitId, type: "ANNULATION_VENTE", quantite: d.quantite, venteId: id, motif: `Annulation ${v.numero} : ${b.motif}`, utilisateurId: req.user.id });
      const r = await tx.vente.update({ where: { id }, data: { statut: "ANNULEE", observations: [v.observations, `Annulée : ${b.motif}`].filter(Boolean).join("\n") } });
      await audit(req, "ANNULATION", "vente", id, b, tx);
      return r;
    });
  });

  // ── Devis
  app.get("/api/devis", { preHandler: requirePerm("devis.gerer") }, async () =>
    prisma.devis.findMany({ orderBy: { date: "desc" }, take: 300, include: { client: { select: { nom: true, prenom: true, telephone: true } } } }));
  app.post("/api/devis", { preHandler: requirePerm("devis.gerer") }, async (req) => {
    const b = parse(z.object({
      clientId: z.string().uuid(), activite: z.enum(["MOBILE", "SIEGE", "COMMERCE"]), objet: z.string().trim().min(2),
      lignes: z.array(z.object({ designation: z.string().trim().min(1), quantite: z.coerce.number().positive(), prixUnitaire: z.coerce.number().int().min(0) })).min(1),
      validiteJours: z.coerce.number().int().min(1).default(15), observations: optStr,
    }), req.body);
    const lignes = b.lignes.map((l) => ({ ...l, montant: Math.round(l.quantite * l.prixUnitaire) }));
    const d = await prisma.$transaction(async (tx) => tx.devis.create({
      data: { ...b, lignes, montantTotal: lignes.reduce((s, l) => s + l.montant, 0), numero: await nextNumero(tx, "DEV"), creeParId: req.user.id },
    }));
    await audit(req, "CREATION", "devis", d.id, { numero: d.numero });
    return d;
  });
  app.post("/api/devis/:id/statut", { preHandler: requirePerm("devis.gerer") }, async (req) => {
    const { id } = req.params as { id: string };
    const b = parse(z.object({ statut: z.enum(["BROUILLON", "ENVOYE", "ACCEPTE", "REFUSE"]) }), req.body);
    return prisma.devis.update({ where: { id }, data: b });
  });
}

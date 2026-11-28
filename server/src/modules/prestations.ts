import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../db.ts";
import { parse, optStr } from "../lib/util.ts";
import { badRequest, conflict, notFound } from "../lib/errors.ts";
import { audit } from "../lib/audit.ts";
import { requirePerm } from "../plugins/auth.ts";

const prestBody = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{2,20}$/, "Code : 2 à 20 caractères (A-Z, 0-9, -)"),
  libelle: z.string().trim().min(2),
  activite: z.enum(["MOBILE", "SIEGE"]),
  categorieRecette: z.enum(["LAVAGE_MOBILE", "LAVERIE_FIXE", "REPASSAGE", "AUTRES"]),
  modeTarification: z.enum(["PAR_ARTICLE", "SUR_DEVIS"]).default("PAR_ARTICLE"),
  description: optStr,
  inclutLavage: z.boolean().default(false), inclutSechage: z.boolean().default(false),
  inclutRepassage: z.boolean().default(false), inclutPliage: z.boolean().default(false),
  actif: z.boolean().default(true), ordre: z.number().int().default(0),
});
const tarifBody = z.object({
  article: z.string().trim().min(1),
  prixUnitaire: z.number().int().min(0).nullable().optional(),
  surDevis: z.boolean().default(false),
  actif: z.boolean().default(true),
});

export default async function prestationsRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  app.get("/api/prestations", { preHandler: requirePerm("prestations.voir", "tarifs.gerer") }, async (req) => {
    const q = req.query as { activite?: string; actifs?: string };
    return prisma.prestation.findMany({
      where: { ...(q.activite ? { activite: q.activite as "MOBILE" | "SIEGE" } : {}), ...(q.actifs ? { actif: true } : {}) },
      include: { tarifs: { where: q.actifs ? { actif: true } : undefined, orderBy: { article: "asc" } } },
      orderBy: [{ activite: "asc" }, { ordre: "asc" }, { libelle: "asc" }],
    });
  });

  app.post("/api/prestations", { preHandler: requirePerm("tarifs.gerer") }, async (req) => {
    const b = parse(prestBody, req.body);
    if (await prisma.prestation.findUnique({ where: { code: b.code } })) throw conflict("Code déjà utilisé");
    const p = await prisma.prestation.create({ data: b });
    await audit(req, "CREATION", "prestation", p.id, b);
    return p;
  });

  app.put("/api/prestations/:id", { preHandler: requirePerm("tarifs.gerer") }, async (req) => {
    const { id } = req.params as { id: string };
    const b = parse(prestBody.partial().omit({ code: true }), req.body);
    const p = await prisma.prestation.update({ where: { id }, data: b });
    await audit(req, "MODIFICATION", "prestation", id, b);
    return p;
  });

  app.post("/api/prestations/:id/tarifs", { preHandler: requirePerm("tarifs.gerer") }, async (req) => {
    const { id } = req.params as { id: string };
    const b = parse(tarifBody, req.body);
    if (!b.surDevis && (b.prixUnitaire === null || b.prixUnitaire === undefined)) throw badRequest("Saisir un prix ou cocher « sur devis »");
    if (await prisma.tarif.findUnique({ where: { prestationId_article: { prestationId: id, article: b.article } } })) throw conflict("Cet article a déjà un tarif pour cette prestation");
    const t = await prisma.tarif.create({ data: { ...b, prixUnitaire: b.surDevis ? null : b.prixUnitaire, prestationId: id } });
    await audit(req, "CREATION", "tarif", t.id, b);
    return t;
  });

  app.put("/api/tarifs/:id", { preHandler: requirePerm("tarifs.gerer") }, async (req) => {
    const { id } = req.params as { id: string };
    const b = parse(tarifBody.partial(), req.body);
    const avant = await prisma.tarif.findUnique({ where: { id } });
    if (!avant) throw notFound();
    const surDevis = b.surDevis ?? avant.surDevis;
    const prix = b.prixUnitaire === undefined ? avant.prixUnitaire : b.prixUnitaire;
    if (!surDevis && (prix === null || prix === undefined)) throw badRequest("Saisir un prix ou cocher « sur devis »");
    const t = await prisma.tarif.update({ where: { id }, data: { ...b, prixUnitaire: surDevis ? null : prix } });
    await audit(req, "MODIFICATION_TARIF", "tarif", id, { avant: avant.prixUnitaire, apres: t.prixUnitaire, article: t.article });
    return t;
  });
}

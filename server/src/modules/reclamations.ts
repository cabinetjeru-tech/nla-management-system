import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../db.ts";
import { parse, optStr } from "../lib/util.ts";
import { notFound } from "../lib/errors.ts";
import { audit } from "../lib/audit.ts";
import { requirePerm } from "../plugins/auth.ts";
import { nextNumero } from "../lib/numbering.ts";

export default async function reclamationsRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);
  const include = {
    client: { select: { id: true, nom: true, prenom: true, telephone: true } },
    intervention: { select: { id: true, numero: true } }, commande: { select: { id: true, numero: true } }, vente: { select: { id: true, numero: true } },
    agentConcerne: { select: { id: true, nom: true, prenom: true } },
  } as const;

  app.get("/api/reclamations", { preHandler: requirePerm("reclamations.voir") }, async (req) => {
    const q = req.query as { statut?: string };
    return prisma.reclamation.findMany({ where: q.statut ? { statut: q.statut as never } : undefined, include, orderBy: { date: "desc" }, take: 500 });
  });

  const body = z.object({
    clientId: z.string().uuid(),
    interventionId: z.string().uuid().optional().nullable(),
    commandeId: z.string().uuid().optional().nullable(),
    venteId: z.string().uuid().optional().nullable(),
    nature: z.string().trim().min(3),
    description: optStr,
    agentConcerneId: z.string().uuid().optional().nullable(),
  });
  app.post("/api/reclamations", { preHandler: requirePerm("reclamations.gerer") }, async (req) => {
    const b = parse(body, req.body);
    const r = await prisma.$transaction(async (tx) => tx.reclamation.create({ data: { ...b, numero: await nextNumero(tx, "RCL") }, include }));
    await audit(req, "CREATION", "reclamation", r.id, b);
    return r;
  });

  app.put("/api/reclamations/:id", { preHandler: requirePerm("reclamations.gerer") }, async (req) => {
    const { id } = req.params as { id: string };
    const b = parse(body.partial().extend({
      solutionProposee: optStr, decision: optStr,
      statut: z.enum(["OUVERTE", "EN_COURS", "RESOLUE", "REJETEE"]).optional(),
    }), req.body);
    const r0 = await prisma.reclamation.findUnique({ where: { id } });
    if (!r0) throw notFound();
    const clos = b.statut === "RESOLUE" || b.statut === "REJETEE";
    const r = await prisma.reclamation.update({
      where: { id }, include,
      data: { ...b, traiteeParId: req.user.id, dateResolution: clos && !r0.dateResolution ? new Date() : undefined },
    });
    await audit(req, "MODIFICATION", "reclamation", id, b);
    return r;
  });
}

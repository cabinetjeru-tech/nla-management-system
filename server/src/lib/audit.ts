import type { FastifyRequest } from "fastify";
import { prisma, type Db } from "../db.ts";

export async function audit(req: FastifyRequest | null, action: string, entite: string, entiteId?: string | null, details?: unknown, db: Db = prisma) {
  await db.historiqueAction.create({
    data: {
      utilisateurId: req?.user?.id ?? null,
      action, entite, entiteId: entiteId ?? null,
      details: details === undefined ? undefined : JSON.parse(JSON.stringify(details)),
      ip: req?.ip ?? null,
    },
  });
}

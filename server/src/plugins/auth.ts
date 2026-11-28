import fp from "fastify-plugin";
import jwt from "@fastify/jwt";
import type { FastifyReply, FastifyRequest } from "fastify";
import { prisma } from "../db.ts";
import { config } from "../config.ts";
import { forbidden, unauthorized } from "../lib/errors.ts";

export interface SessionUser {
  id: string;
  identifiant: string;
  nomComplet: string;
  roleCode: string;
  roleNom: string;
  employeId: string | null;
  permissions: Set<string>;
  doitChangerMdp: boolean;
}

declare module "fastify" {
  interface FastifyInstance {
    authenticate: (req: FastifyRequest, rep: FastifyReply) => Promise<void>;
  }
}
declare module "@fastify/jwt" {
  interface FastifyJWT {
    payload: { sub: string; v: number };
    user: SessionUser;
  }
}

export async function chargerSession(userId: string, version?: number): Promise<SessionUser | null> {
  const u = await prisma.utilisateur.findUnique({
    where: { id: userId },
    include: { role: { include: { permissions: { include: { permission: true } } } } },
  });
  if (!u || !u.actif) return null;
  if (version !== undefined && u.versionJeton !== version) return null;
  return {
    id: u.id,
    identifiant: u.identifiant,
    nomComplet: u.nomComplet,
    roleCode: u.role.code,
    roleNom: u.role.nom,
    employeId: u.employeId,
    permissions: new Set(u.role.permissions.map((p) => p.permission.code)),
    doitChangerMdp: u.doitChangerMdp,
  };
}

export default fp(async (app) => {
  await app.register(jwt, { secret: config.jwtSecret, sign: { expiresIn: config.sessionDuree }, decoratorName: "jwtUser" as never });
  app.decorateRequest("user", null as never);
  app.decorate("authenticate", async (req: FastifyRequest) => {
    let payload: { sub: string; v: number };
    try {
      payload = await req.jwtVerify<{ sub: string; v: number }>();
    } catch {
      throw unauthorized("Session expirée ou invalide. Veuillez vous reconnecter.");
    }
    const s = await chargerSession(payload.sub, payload.v);
    if (!s) throw unauthorized("Compte désactivé ou session révoquée");
    req.user = s;
  });
});

/** Exige au moins une des permissions listées */
export function requirePerm(...perms: string[]) {
  return async (req: FastifyRequest) => {
    if (!req.user) throw unauthorized();
    if (!perms.some((p) => req.user.permissions.has(p))) throw forbidden();
  };
}
export const has = (req: FastifyRequest, p: string) => req.user?.permissions.has(p) ?? false;

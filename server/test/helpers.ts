import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/app.ts";
import { prisma } from "../src/db.ts";
import { seed } from "../prisma/seed.ts";

export let app: FastifyInstance;
export const tokens: Record<string, string> = {};

export async function demarrer() {
  await seed({ motDePasseAdmin: "Admin2026", silencieux: true });
  app = await buildApp({ logger: false });
  await app.ready();
  tokens.admin = await login("admin", "Admin2026");
  return app;
}

export async function login(identifiant: string, motDePasse: string) {
  const r = await app.inject({ method: "POST", url: "/api/auth/login", payload: { identifiant, motDePasse } });
  if (r.statusCode !== 200) throw new Error(`login ${identifiant}: ${r.body}`);
  return r.json().token as string;
}

export async function api(token: string, method: string, url: string, payload?: unknown) {
  const r = await app.inject({ method: method as never, url, payload: payload as never, headers: { authorization: `Bearer ${token}` } });
  let body: any = null;
  try { body = r.json(); } catch { body = r.rawPayload; }
  return { status: r.statusCode, body, headers: r.headers, raw: r.rawPayload };
}

/** Crée un employé + un compte utilisateur avec le rôle donné */
export async function creerCompte(role: string, identifiant: string, employe?: Partial<{ estAgentMobile: boolean; tauxCommission: number }>) {
  const roleRow = await prisma.role.findUniqueOrThrow({ where: { code: role } });
  const e = await api(tokens.admin, "POST", "/api/employes", { nom: "TEST", prenom: identifiant, fonction: role, ...employe });
  const u = await api(tokens.admin, "POST", "/api/utilisateurs", { identifiant, nomComplet: `Test ${identifiant}`, roleId: roleRow.id, employeId: e.body.id, motDePasse: "Motdepasse1" });
  if (u.status !== 200) throw new Error(JSON.stringify(u.body));
  tokens[identifiant] = await login(identifiant, "Motdepasse1");
  return { employeId: e.body.id as string, userId: u.body.id as string };
}

export async function fermer() {
  await app.close();
  await prisma.$disconnect();
}

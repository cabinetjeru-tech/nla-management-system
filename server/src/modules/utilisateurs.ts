import type { FastifyInstance } from "fastify";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../db.ts";
import { parse, optStr } from "../lib/util.ts";
import { badRequest, conflict, notFound } from "../lib/errors.ts";
import { audit } from "../lib/audit.ts";
import { requirePerm } from "../plugins/auth.ts";
import { PERMISSIONS } from "../lib/permissions.ts";
import { verifierRobustesse } from "./auth.ts";

const userSel = {
  id: true, identifiant: true, nomComplet: true, actif: true, derniereConnexion: true, doitChangerMdp: true, createdAt: true,
  role: { select: { id: true, code: true, nom: true } },
  employe: { select: { id: true, code: true, nom: true, prenom: true } },
} as const;

export default async function utilisateursRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  // ── Utilisateurs
  app.get("/api/utilisateurs", { preHandler: requirePerm("utilisateurs.gerer") }, async () =>
    prisma.utilisateur.findMany({ select: userSel, orderBy: { nomComplet: "asc" } }));

  const userBody = z.object({
    identifiant: z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{3,40}$/, "3 à 40 caractères : lettres, chiffres, . _ -"),
    nomComplet: z.string().trim().min(2),
    roleId: z.string().uuid(),
    employeId: z.string().uuid().optional().nullable(),
    motDePasse: z.string().optional(),
    actif: z.boolean().optional(),
  });

  app.post("/api/utilisateurs", { preHandler: requirePerm("utilisateurs.gerer") }, async (req) => {
    const b = parse(userBody, req.body);
    if (!b.motDePasse) throw badRequest("Mot de passe initial requis");
    verifierRobustesse(b.motDePasse);
    if (await prisma.utilisateur.findUnique({ where: { identifiant: b.identifiant } })) throw conflict("Cet identifiant existe déjà");
    const u = await prisma.utilisateur.create({
      data: {
        identifiant: b.identifiant, nomComplet: b.nomComplet, roleId: b.roleId, employeId: b.employeId || null,
        motDePasseHash: await bcrypt.hash(b.motDePasse, 10), doitChangerMdp: true, actif: b.actif ?? true,
      },
      select: userSel,
    });
    await audit(req, "CREATION", "utilisateur", u.id, { identifiant: u.identifiant, role: u.role.code });
    return u;
  });

  app.put("/api/utilisateurs/:id", { preHandler: requirePerm("utilisateurs.gerer") }, async (req) => {
    const { id } = req.params as { id: string };
    const b = parse(userBody.partial(), req.body);
    const u0 = await prisma.utilisateur.findUnique({ where: { id }, include: { role: true } });
    if (!u0) throw notFound();
    // Empêche de retirer le dernier administrateur actif
    if (u0.role.code === "ADMIN" && (b.actif === false || (b.roleId && b.roleId !== u0.roleId))) {
      const nbAdmins = await prisma.utilisateur.count({ where: { actif: true, role: { code: "ADMIN" } } });
      if (nbAdmins <= 1) throw badRequest("Impossible : c'est le dernier administrateur actif");
    }
    const data: Record<string, unknown> = {
      nomComplet: b.nomComplet, roleId: b.roleId, actif: b.actif,
      employeId: b.employeId === undefined ? undefined : b.employeId || null,
    };
    if (b.motDePasse) {
      verifierRobustesse(b.motDePasse);
      data.motDePasseHash = await bcrypt.hash(b.motDePasse, 10);
      data.doitChangerMdp = true;
    }
    if (b.motDePasse || b.actif === false || b.roleId) data.versionJeton = { increment: 1 };
    const u = await prisma.utilisateur.update({ where: { id }, data, select: userSel });
    await audit(req, "MODIFICATION", "utilisateur", id, { ...b, motDePasse: b.motDePasse ? "***" : undefined });
    return u;
  });

  // ── Rôles et permissions
  app.get("/api/permissions", { preHandler: requirePerm("roles.gerer", "utilisateurs.gerer") }, async () => PERMISSIONS);

  app.get("/api/roles", { preHandler: requirePerm("roles.gerer", "utilisateurs.gerer") }, async () => {
    const roles = await prisma.role.findMany({
      include: { permissions: { include: { permission: true } }, _count: { select: { utilisateurs: true } } },
      orderBy: { nom: "asc" },
    });
    return roles.map((r) => ({
      id: r.id, code: r.code, nom: r.nom, description: r.description, systeme: r.systeme,
      nbUtilisateurs: r._count.utilisateurs, permissions: r.permissions.map((p) => p.permission.code),
    }));
  });

  const roleBody = z.object({
    nom: z.string().trim().min(2), description: optStr,
    permissions: z.array(z.string()),
  });

  async function setPerms(roleId: string, codes: string[]) {
    const perms = await prisma.permission.findMany({ where: { code: { in: codes } } });
    await prisma.$transaction([
      prisma.rolePermission.deleteMany({ where: { roleId } }),
      prisma.rolePermission.createMany({ data: perms.map((p) => ({ roleId, permissionId: p.id })) }),
    ]);
  }

  app.post("/api/roles", { preHandler: requirePerm("roles.gerer") }, async (req) => {
    const b = parse(roleBody, req.body);
    const code = "PERSO_" + b.nom.toUpperCase().normalize("NFD").replace(/[^A-Z0-9]+/g, "_").slice(0, 30);
    if (await prisma.role.findUnique({ where: { code } })) throw conflict("Un rôle porte déjà ce nom");
    const r = await prisma.role.create({ data: { code, nom: b.nom, description: b.description } });
    await setPerms(r.id, b.permissions);
    await audit(req, "CREATION", "role", r.id, b);
    return r;
  });

  app.put("/api/roles/:id", { preHandler: requirePerm("roles.gerer") }, async (req) => {
    const { id } = req.params as { id: string };
    const b = parse(roleBody, req.body);
    const r = await prisma.role.findUnique({ where: { id } });
    if (!r) throw notFound();
    if (r.code === "ADMIN") throw badRequest("Le rôle Administrateur conserve toujours toutes les autorisations");
    await prisma.role.update({ where: { id }, data: { nom: b.nom, description: b.description } });
    await setPerms(id, b.permissions);
    await audit(req, "MODIFICATION", "role", id, b);
    return { ok: true };
  });

  app.delete("/api/roles/:id", { preHandler: requirePerm("roles.gerer") }, async (req) => {
    const { id } = req.params as { id: string };
    const r = await prisma.role.findUnique({ where: { id }, include: { _count: { select: { utilisateurs: true } } } });
    if (!r) throw notFound();
    if (r.systeme) throw badRequest("Les rôles prédéfinis ne peuvent pas être supprimés");
    if (r._count.utilisateurs > 0) throw badRequest("Ce rôle est attribué à des utilisateurs");
    await prisma.role.delete({ where: { id } });
    await audit(req, "SUPPRESSION", "role", id, { nom: r.nom });
    return { ok: true };
  });

  // ── Journal
  app.get("/api/journal/connexions", { preHandler: requirePerm("journal.voir") }, async () =>
    prisma.historiqueConnexion.findMany({ orderBy: { date: "desc" }, take: 300 }));

  app.get("/api/journal/actions", { preHandler: requirePerm("journal.voir") }, async (req) => {
    const q = req.query as { entite?: string };
    return prisma.historiqueAction.findMany({
      where: q.entite ? { entite: q.entite } : undefined,
      orderBy: { date: "desc" }, take: 500,
      include: { utilisateur: { select: { nomComplet: true, identifiant: true } } },
    });
  });
}

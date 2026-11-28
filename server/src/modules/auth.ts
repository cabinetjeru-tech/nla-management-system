import type { FastifyInstance } from "fastify";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../db.ts";
import { parse } from "../lib/util.ts";
import { badRequest, unauthorized } from "../lib/errors.ts";
import { audit } from "../lib/audit.ts";

const MAX_ECHECS = 5;
const FENETRE_MIN = 15;

export const sessionPublique = (u: import("../plugins/auth.ts").SessionUser) => ({
  id: u.id, identifiant: u.identifiant, nomComplet: u.nomComplet, roleCode: u.roleCode, roleNom: u.roleNom,
  employeId: u.employeId, permissions: [...u.permissions], doitChangerMdp: u.doitChangerMdp,
});

export function verifierRobustesse(mdp: string) {
  if (mdp.length < 8) throw badRequest("Le mot de passe doit contenir au moins 8 caractères");
  if (!/[0-9]/.test(mdp) || !/[A-Za-z]/.test(mdp)) throw badRequest("Le mot de passe doit contenir des lettres et des chiffres");
}

export default async function authRoutes(app: FastifyInstance) {
  app.post("/api/auth/login", { config: { rateLimit: { max: 20, timeWindow: "1 minute" } } }, async (req) => {
    const body = parse(z.object({ identifiant: z.string().trim().min(1), motDePasse: z.string().min(1) }), req.body);
    const identifiant = body.identifiant.toLowerCase();
    const ua = String(req.headers["user-agent"] ?? "").slice(0, 300);
    const depuis = new Date(Date.now() - FENETRE_MIN * 60000);
    const echecs = await prisma.historiqueConnexion.count({ where: { identifiant, succes: false, date: { gte: depuis } } });
    if (echecs >= MAX_ECHECS) {
      throw unauthorized(`Trop de tentatives échouées. Réessayez dans ${FENETRE_MIN} minutes.`);
    }
    const u = await prisma.utilisateur.findUnique({ where: { identifiant } });
    const ok = u ? await bcrypt.compare(body.motDePasse, u.motDePasseHash) : false;
    if (!u || !ok || !u.actif) {
      await prisma.historiqueConnexion.create({
        data: { identifiant, succes: false, utilisateurId: u?.id, motif: !u ? "Identifiant inconnu" : !ok ? "Mot de passe incorrect" : "Compte désactivé", ip: req.ip, agentUtilisateur: ua },
      });
      throw unauthorized(u && ok && !u.actif ? "Ce compte est désactivé" : "Identifiant ou mot de passe incorrect");
    }
    await prisma.$transaction([
      prisma.historiqueConnexion.create({ data: { identifiant, succes: true, utilisateurId: u.id, ip: req.ip, agentUtilisateur: ua } }),
      prisma.utilisateur.update({ where: { id: u.id }, data: { derniereConnexion: new Date() } }),
    ]);
    const { chargerSession } = await import("../plugins/auth.ts");
    const s = (await chargerSession(u.id))!;
    const token = app.jwt.sign({ sub: u.id, v: u.versionJeton });
    return { token, utilisateur: sessionPublique(s) };
  });

  app.get("/api/auth/me", { onRequest: [app.authenticate] }, async (req) => sessionPublique(req.user));

  app.post("/api/auth/mot-de-passe", { onRequest: [app.authenticate] }, async (req) => {
    const b = parse(z.object({ ancien: z.string().min(1), nouveau: z.string() }), req.body);
    const u = await prisma.utilisateur.findUniqueOrThrow({ where: { id: req.user.id } });
    if (!(await bcrypt.compare(b.ancien, u.motDePasseHash))) throw badRequest("Ancien mot de passe incorrect");
    verifierRobustesse(b.nouveau);
    const upd = await prisma.utilisateur.update({
      where: { id: u.id },
      data: { motDePasseHash: await bcrypt.hash(b.nouveau, 10), doitChangerMdp: false, versionJeton: { increment: 1 } },
    });
    await audit(req, "CHANGEMENT_MOT_DE_PASSE", "utilisateur", u.id);
    return { token: app.jwt.sign({ sub: u.id, v: upd.versionJeton }) };
  });

  /** Déconnecte toutes les sessions de l'utilisateur courant */
  app.post("/api/auth/deconnexion-globale", { onRequest: [app.authenticate] }, async (req) => {
    await prisma.utilisateur.update({ where: { id: req.user.id }, data: { versionJeton: { increment: 1 } } });
    return { ok: true };
  });
}

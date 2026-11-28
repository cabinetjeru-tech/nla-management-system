/**
 * Initialisation de la base : permissions, rôles, agence principale, compte administrateur,
 * catalogue de prestations (sans inventer les tarifs du siège) et catégories de produits.
 * Idempotent : peut être relancé sans créer de doublons.
 */
import bcrypt from "bcryptjs";
import { pathToFileURL } from "node:url";
import { prisma } from "../src/db.ts";
import { PERMISSIONS, ROLES_SYSTEME } from "../src/lib/permissions.ts";

export async function seed(opts: { motDePasseAdmin?: string; silencieux?: boolean } = {}) {
  const log = (m: string) => { if (!opts.silencieux) console.log(m); };
  for (const p of PERMISSIONS) await prisma.permission.upsert({ where: { code: p.code }, create: p, update: { libelle: p.libelle, module: p.module } });
  const perms = await prisma.permission.findMany();
  for (const r of ROLES_SYSTEME) {
    const role = await prisma.role.upsert({ where: { code: r.code }, create: { code: r.code, nom: r.nom, description: r.description, systeme: true }, update: { nom: r.nom, systeme: true } });
    const existants = await prisma.rolePermission.count({ where: { roleId: role.id } });
    // Les permissions par défaut ne sont posées qu'à la création (le promoteur peut ensuite les personnaliser),
    // sauf pour l'administrateur qui reçoit toujours toutes les permissions.
    if (existants === 0 || r.code === "ADMIN") {
      await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
      await prisma.rolePermission.createMany({ data: perms.filter((p) => r.permissions.includes(p.code)).map((p) => ({ roleId: role.id, permissionId: p.id })) });
    }
  }
  log(`✔ ${PERMISSIONS.length} permissions, ${ROLES_SYSTEME.length} rôles`);

  await prisma.agence.upsert({ where: { code: "SIEGE" }, create: { code: "SIEGE", nom: "Siège", principale: true }, update: {} });

  const admin = await prisma.role.findUniqueOrThrow({ where: { code: "ADMIN" } });
  if (!(await prisma.utilisateur.findFirst({ where: { roleId: admin.id } }))) {
    const mdp = opts.motDePasseAdmin ?? process.env.ADMIN_MOT_DE_PASSE ?? "Admin2026";
    await prisma.utilisateur.create({ data: { identifiant: "admin", nomComplet: "Promoteur (administrateur)", roleId: admin.id, motDePasseHash: await bcrypt.hash(mdp, 10), doitChangerMdp: true } });
    log(`✔ Compte administrateur créé : identifiant « admin », mot de passe initial « ${mdp} » (à changer à la première connexion)`);
  }

  // ── Catalogue des prestations
  const prestations = [
    { code: "MOB-LAVAGE", libelle: "Lavage à domicile – vêtement ordinaire", activite: "MOBILE", categorieRecette: "LAVAGE_MOBILE", modeTarification: "PAR_ARTICLE", inclutLavage: true, ordre: 1,
      description: "Chemise, T-shirt, pantalon, jupe, habit ordinaire. L'eau et le linge sont fournis par le client.",
      tarifs: [{ article: "Vêtement ordinaire", prixUnitaire: 50 }] },
    { code: "MOB-LOURD", libelle: "Lavage à domicile – textiles lourds / volumineux", activite: "MOBILE", categorieRecette: "LAVAGE_MOBILE", modeTarification: "SUR_DEVIS", inclutLavage: true, ordre: 2,
      description: "Prix négocié ou devis : jamais facturé automatiquement à 50 FCFA.",
      tarifs: ["Couette", "Drap", "Rideau", "Grande couverture", "Tapis", "Autre textile lourd"].map((a) => ({ article: a, surDevis: true })) },
    { code: "MOB-SPECIAL", libelle: "Prestation spéciale négociée (mobile)", activite: "MOBILE", categorieRecette: "LAVAGE_MOBILE", modeTarification: "SUR_DEVIS", ordre: 3, tarifs: [] },
    { code: "SIE-LAV", libelle: "Lavage seul", activite: "SIEGE", categorieRecette: "LAVERIE_FIXE", inclutLavage: true, ordre: 10 },
    { code: "SIE-SEC", libelle: "Séchage seul", activite: "SIEGE", categorieRecette: "LAVERIE_FIXE", inclutSechage: true, ordre: 11 },
    { code: "SIE-REP", libelle: "Repassage seul", activite: "SIEGE", categorieRecette: "REPASSAGE", inclutRepassage: true, ordre: 12 },
    { code: "SIE-LS", libelle: "Lavage et séchage", activite: "SIEGE", categorieRecette: "LAVERIE_FIXE", inclutLavage: true, inclutSechage: true, ordre: 13 },
    { code: "SIE-LR", libelle: "Lavage et repassage", activite: "SIEGE", categorieRecette: "LAVERIE_FIXE", inclutLavage: true, inclutRepassage: true, ordre: 14 },
    { code: "SIE-COMPLET", libelle: "Lavage, séchage, repassage et pliage", activite: "SIEGE", categorieRecette: "LAVERIE_FIXE", inclutLavage: true, inclutSechage: true, inclutRepassage: true, inclutPliage: true, ordre: 15 },
    { code: "SIE-SPECIAL", libelle: "Traitement spécial", activite: "SIEGE", categorieRecette: "LAVERIE_FIXE", modeTarification: "SUR_DEVIS", ordre: 16 },
  ] as const;
  for (const p of prestations) {
    const { tarifs, ...data } = p as typeof p & { tarifs?: { article: string; prixUnitaire?: number; surDevis?: boolean }[] };
    const pr = await prisma.prestation.upsert({ where: { code: data.code }, create: data as never, update: {} });
    for (const t of tarifs ?? []) {
      await prisma.tarif.upsert({ where: { prestationId_article: { prestationId: pr.id, article: t.article } }, create: { prestationId: pr.id, article: t.article, prixUnitaire: t.prixUnitaire ?? null, surDevis: t.surDevis ?? false }, update: {} });
    }
  }
  log(`✔ ${prestations.length} prestations (les tarifs du siège sont à saisir par le promoteur)`);

  const categories = ["Détergents", "Lessives", "Savons", "Assouplissants", "Détachants", "Produits désinfectants", "Produits de blanchisserie",
    "Matériels de lavage", "Équipements de pressing", "Accessoires de laverie", "Pièces et équipements de machines à laver"];
  for (const nom of categories) await prisma.categorieProduit.upsert({ where: { nom }, create: { nom }, update: {} });
  log(`✔ ${categories.length} catégories de produits`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  seed().then(() => prisma.$disconnect()).catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
}

/**
 * Sauvegarde / restauration de la base sans outil externe (pas de pg_dump) :
 * chaque table est exportée en JSON par PostgreSQL (json_agg) puis compressée (.nlabak = JSON gzip).
 * La restauration réinsère les lignes avec json_populate_recordset, dans l'ordre des clés étrangères,
 * en une seule transaction : en cas d'erreur, rien n'est modifié.
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { prisma } from "../db.ts";
import { config } from "../config.ts";
import { lireParametres } from "../lib/parametres.ts";

const FORMAT = "NLA-SAUVEGARDE";
const EXT = ".nlabak";
const horodatage = () => {
  const d = new Date(), p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}-${String(d.getMilliseconds()).padStart(3, "0")}`;
};
const q = (t: string) => `"${t.replace(/"/g, '""')}"`;

export async function dossiersSauvegarde() {
  fs.mkdirSync(config.backupDir, { recursive: true });
  const p = await lireParametres();
  const sec = (p.sauvegarde.dossierSecondaire || config.backupDirSecondaire || "").trim();
  return { principal: config.backupDir, secondaire: sec || null, secondaireDisponible: !!sec && fs.existsSync(sec) };
}

/** Tables métier dans l'ordre des dépendances (parents avant enfants) */
async function tablesOrdonnees(): Promise<string[]> {
  const tables = (await prisma.$queryRaw<{ t: string }[]>`SELECT tablename AS t FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`).map((r) => r.t);
  const fks = await prisma.$queryRaw<{ enfant: string; parent: string }[]>`
    SELECT c.conrelid::regclass::text AS enfant, c.confrelid::regclass::text AS parent
    FROM pg_constraint c JOIN pg_namespace n ON n.oid = c.connamespace
    WHERE c.contype = 'f' AND n.nspname = 'public'`;
  const nom = (x: string) => x.replace(/^"|"$/g, "").replace(/^public\./, "");
  const deps = new Map(tables.map((t) => [t, new Set<string>()]));
  for (const f of fks) if (nom(f.enfant) !== nom(f.parent)) deps.get(nom(f.enfant))?.add(nom(f.parent));
  const ordre: string[] = [], vus = new Set<string>();
  const visiter = (t: string, pile = new Set<string>()) => {
    if (vus.has(t) || pile.has(t)) return;
    pile.add(t);
    for (const p of deps.get(t) ?? []) visiter(p, pile);
    vus.add(t); ordre.push(t);
  };
  tables.sort().forEach((t) => visiter(t));
  return ordre;
}

export async function exporterBase() {
  const tables = await tablesOrdonnees();
  const donnees: Record<string, unknown[]> = {};
  for (const t of tables) {
    const r = await prisma.$queryRawUnsafe<{ j: unknown[] }[]>(`SELECT COALESCE(json_agg(x), '[]'::json) AS j FROM ${q(t)} x`);
    donnees[t] = r[0].j;
  }
  const migrations = (await prisma.$queryRaw<{ m: string }[]>`SELECT migration_name AS m FROM "_prisma_migrations" WHERE finished_at IS NOT NULL ORDER BY 1`).map((r) => r.m);
  return { format: FORMAT, version: 1, application: "NLA MANAGEMENT SYSTEM", date: new Date().toISOString(), migrations, tables: donnees };
}

export async function sauvegarder(type: "AUTOMATIQUE" | "MANUELLE" | "AVANT_RESTAURATION", userId?: string | null) {
  const d = await dossiersSauvegarde();
  const fichier = `nla-${type.toLowerCase().replace(/_/g, "-")}-${horodatage()}${EXT}`;
  const cible = path.join(d.principal, fichier);
  const t0 = Date.now();
  try {
    const contenu = zlib.gzipSync(Buffer.from(JSON.stringify(await exporterBase())), { level: 9 });
    fs.writeFileSync(cible + ".tmp", contenu);
    fs.renameSync(cible + ".tmp", cible);
    const destinations = [cible];
    let message = "Sauvegarde réussie";
    if (d.secondaire) {
      if (d.secondaireDisponible) {
        try { fs.copyFileSync(cible, path.join(d.secondaire, fichier)); destinations.push(path.join(d.secondaire, fichier)); }
        catch (e) { message += ` – copie sur le support externe impossible : ${(e as Error).message}`; }
      } else message += " – support externe non branché (copie non effectuée)";
    }
    const s = await prisma.sauvegarde.create({ data: { fichier, tailleOctets: BigInt(contenu.length), type, statut: "REUSSIE", destinations, message, dureeMs: Date.now() - t0, declencheParId: userId ?? null } });
    await rotation();
    return s;
  } catch (e) {
    await prisma.sauvegarde.create({ data: { fichier, type, statut: "ECHOUEE", destinations: [], message: (e as Error).message.slice(0, 1000), dureeMs: Date.now() - t0, declencheParId: userId ?? null } }).catch(() => undefined);
    throw new Error("Échec de la sauvegarde : " + (e as Error).message);
  }
}

async function rotation() {
  const p = await lireParametres();
  const fichiers = fs.readdirSync(config.backupDir).filter((f) => f.startsWith("nla-automatique-") && f.endsWith(EXT)).sort().reverse();
  for (const f of fichiers.slice(p.sauvegarde.conserverNombre)) fs.rmSync(path.join(config.backupDir, f), { force: true });
}

export function cheminSauvegarde(fichier: string) {
  if (!/^nla-[\w-]+\.nlabak$/.test(fichier)) throw new Error("Nom de fichier invalide");
  const p = path.join(config.backupDir, fichier);
  if (!fs.existsSync(p)) throw new Error("Fichier de sauvegarde introuvable");
  return p;
}

function lireFichier(contenu: Buffer) {
  let data: { format?: string; tables?: Record<string, unknown[]>; migrations?: string[] };
  try { data = JSON.parse(zlib.gunzipSync(contenu).toString("utf8")); } catch { throw new Error("Ce fichier n'est pas une sauvegarde NLA valide"); }
  if (data.format !== FORMAT || !data.tables) throw new Error("Ce fichier n'est pas une sauvegarde NLA valide");
  return data as { tables: Record<string, unknown[]>; migrations?: string[] };
}

/** Enregistre un fichier importé (clé USB…) dans le dossier des sauvegardes après vérification */
export function importerFichier(contenu: Buffer) {
  lireFichier(contenu);
  const fichier = `nla-importee-${horodatage()}${EXT}`;
  fs.mkdirSync(config.backupDir, { recursive: true });
  fs.writeFileSync(path.join(config.backupDir, fichier), contenu);
  return fichier;
}

/** Restauration complète. Une sauvegarde de sécurité de l'état actuel est faite juste avant. */
export async function restaurer(fichier: string, userId: string) {
  const chemin = cheminSauvegarde(fichier);
  const contenu = fs.readFileSync(chemin);
  const data = lireFichier(contenu);
  const securite = await sauvegarder("AVANT_RESTAURATION", userId);
  const tables = await tablesOrdonnees();
  await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`TRUNCATE ${tables.map(q).join(", ")} CASCADE`);
    for (const t of tables) {
      const lignes = data.tables[t] ?? [];
      for (let i = 0; i < lignes.length; i += 1000) {
        await tx.$executeRawUnsafe(`INSERT INTO ${q(t)} SELECT * FROM json_populate_recordset(NULL::${q(t)}, $1::json)`, JSON.stringify(lignes.slice(i, i + 1000)));
      }
    }
  }, { timeout: 10 * 60000, maxWait: 60000 });
  await prisma.sauvegarde.create({ data: { fichier: securite.fichier, tailleOctets: securite.tailleOctets, type: "AVANT_RESTAURATION", statut: "REUSSIE", destinations: securite.destinations, message: `Sauvegarde de sécurité avant restauration de ${fichier}`, declencheParId: userId } });
  // La sauvegarde restaurée ne figure pas dans son propre contenu : on la réinscrit dans l'historique
  if (!(await prisma.sauvegarde.findFirst({ where: { fichier } }))) {
    await prisma.sauvegarde.create({ data: { fichier, tailleOctets: BigInt(contenu.length), type: fichier.startsWith("nla-automatique-") ? "AUTOMATIQUE" : "MANUELLE", statut: "REUSSIE", destinations: [chemin], message: "Sauvegarde restaurée", declencheParId: userId } });
  }
  await prisma.historiqueAction.create({ data: { action: "RESTAURATION", entite: "sauvegarde", details: { fichier, securite: securite.fichier } } });
  // Les sessions sont révoquées : chacun se reconnecte sur les données restaurées
  await prisma.utilisateur.updateMany({ data: { versionJeton: { increment: 1 } } });
  return { securite: securite.fichier };
}

/** Planificateur : sauvegarde quotidienne, avec rattrapage si l'ordinateur était éteint à l'heure prévue. */
export function demarrerPlanificateur(log: (m: string) => void) {
  let enCours = false;
  const tick = async () => {
    if (enCours) return;
    try {
      const p = await lireParametres();
      if (!p.sauvegarde.active) return;
      const now = new Date();
      const [h, m] = p.sauvegarde.heure.split(":").map(Number);
      let echeance = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m);
      if (echeance > now) echeance = new Date(echeance.getTime() - 86400000);
      const derniere = await prisma.sauvegarde.findFirst({ where: { type: "AUTOMATIQUE", statut: "REUSSIE" }, orderBy: { date: "desc" } });
      const echecRecent = await prisma.sauvegarde.findFirst({ where: { type: "AUTOMATIQUE", statut: "ECHOUEE", date: { gte: new Date(now.getTime() - 3600000) } } });
      if ((!derniere || derniere.date < echeance) && !echecRecent) {
        enCours = true;
        const s = await sauvegarder("AUTOMATIQUE");
        log(`Sauvegarde automatique : ${s.fichier}`);
      }
    } catch (e) { log("Sauvegarde automatique en échec : " + (e as Error).message); }
    finally { enCours = false; }
  };
  const t = setInterval(tick, 60000);
  setTimeout(tick, 15000);
  return () => clearInterval(t);
}

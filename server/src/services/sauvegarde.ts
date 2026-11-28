import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
import path from "node:path";
import { prisma } from "../db.ts";
import { config } from "../config.ts";
import { lireParametres } from "../lib/parametres.ts";

const run = promisify(execFile);
const outil = (nom: string) => (config.pgBinDir ? path.join(config.pgBinDir, process.platform === "win32" ? `${nom}.exe` : nom) : nom);
/** URL libpq (sans le paramètre ?schema propre à Prisma) */
const urlPg = () => { const u = new URL(config.databaseUrl); u.searchParams.delete("schema"); return u.toString(); };
const horodatage = () => new Date().toISOString().replace(/[:T]/g, "-").slice(0, 19);

export function dossiersSauvegarde() {
  fs.mkdirSync(config.backupDir, { recursive: true });
  const sec = config.backupDirSecondaire;
  return { principal: config.backupDir, secondaire: sec || null, secondaireDisponible: !!sec && fs.existsSync(sec) };
}

export async function sauvegarder(type: "AUTOMATIQUE" | "MANUELLE" | "AVANT_RESTAURATION", userId?: string | null) {
  const d = dossiersSauvegarde();
  const fichier = `nla-${type.toLowerCase()}-${horodatage()}.dump`;
  const cible = path.join(d.principal, fichier);
  const t0 = Date.now();
  try {
    await run(outil("pg_dump"), ["--format=custom", "--no-owner", "--no-privileges", `--file=${cible}`, `--dbname=${urlPg()}`], { timeout: 10 * 60000 });
    const destinations = [cible];
    let message = "Sauvegarde réussie";
    if (d.secondaire) {
      if (d.secondaireDisponible) {
        try { fs.copyFileSync(cible, path.join(d.secondaire, fichier)); destinations.push(path.join(d.secondaire, fichier)); }
        catch (e) { message += ` – copie secondaire impossible : ${(e as Error).message}`; }
      } else message += " – support secondaire non branché (copie non effectuée)";
    }
    const taille = fs.statSync(cible).size;
    const s = await prisma.sauvegarde.create({ data: { fichier, tailleOctets: BigInt(taille), type, statut: "REUSSIE", destinations, message, dureeMs: Date.now() - t0, declencheParId: userId ?? null } });
    await rotation();
    return s;
  } catch (e) {
    await prisma.sauvegarde.create({ data: { fichier, type, statut: "ECHOUEE", destinations: [], message: (e as Error).message.slice(0, 1000), dureeMs: Date.now() - t0, declencheParId: userId ?? null } });
    throw new Error("Échec de la sauvegarde : " + (e as Error).message);
  }
}

async function rotation() {
  const p = await lireParametres();
  const garder = p.sauvegarde.conserverNombre;
  const fichiers = fs.readdirSync(config.backupDir).filter((f) => f.startsWith("nla-automatique-") && f.endsWith(".dump")).sort().reverse();
  for (const f of fichiers.slice(garder)) fs.rmSync(path.join(config.backupDir, f), { force: true });
}

export function cheminSauvegarde(fichier: string) {
  if (!/^nla-[\w-]+\.dump$/.test(fichier)) throw new Error("Nom de fichier invalide");
  const p = path.join(config.backupDir, fichier);
  if (!fs.existsSync(p)) throw new Error("Fichier de sauvegarde introuvable");
  return p;
}

/** Restauration : une sauvegarde de sécurité est réalisée juste avant. */
export async function restaurer(fichier: string, userId: string) {
  const source = cheminSauvegarde(fichier);
  const securite = await sauvegarder("AVANT_RESTAURATION", userId);
  await run(outil("pg_restore"), ["--clean", "--if-exists", "--no-owner", "--no-privileges", "--single-transaction", `--dbname=${urlPg()}`, source], { timeout: 20 * 60000 });
  // L'historique des sauvegardes est remplacé par celui du fichier restauré : on y réinscrit la sauvegarde de sécurité.
  await prisma.sauvegarde.create({ data: { fichier: securite.fichier, tailleOctets: securite.tailleOctets, type: "AVANT_RESTAURATION", statut: "REUSSIE", destinations: securite.destinations, message: `Sauvegarde de sécurité avant restauration de ${fichier}`, declencheParId: userId } });
  await prisma.historiqueAction.create({ data: { utilisateurId: userId, action: "RESTAURATION", entite: "sauvegarde", details: { fichier, securite: securite.fichier } } }).catch(() => undefined);
  return { securite: securite.fichier };
}

/** Planificateur : vérifie chaque minute si la sauvegarde quotidienne doit être lancée. */
export function demarrerPlanificateur(log: (m: string) => void) {
  let enCours = false;
  const tick = async () => {
    if (enCours) return;
    try {
      const p = await lireParametres();
      if (!p.sauvegarde.active) return;
      const now = new Date();
      const [h, m] = p.sauvegarde.heure.split(":").map(Number);
      // Dernière échéance passée (aujourd'hui à l'heure prévue, sinon hier) : rattrape une sauvegarde manquée (PC éteint)
      let echeance = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m);
      if (echeance > now) echeance = new Date(echeance.getTime() - 86400000);
      const derniere = await prisma.sauvegarde.findFirst({ where: { type: "AUTOMATIQUE", statut: "REUSSIE" }, orderBy: { date: "desc" } });
      const dernierEchec = await prisma.sauvegarde.findFirst({ where: { type: "AUTOMATIQUE", statut: "ECHOUEE", date: { gte: new Date(now.getTime() - 3600000) } } });
      if ((!derniere || derniere.date < echeance) && !dernierEchec) {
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

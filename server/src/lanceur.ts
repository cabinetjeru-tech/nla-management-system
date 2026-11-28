/**
 * Mode « tout-en-un » (application de bureau Windows) :
 *   1. démarre un PostgreSQL embarqué (aucune installation séparée) dans DATA_DIR/pgdata,
 *   2. crée la base au premier lancement, applique les migrations, initialise rôles et compte admin,
 *   3. démarre le serveur NLA, puis arrête proprement PostgreSQL à la fermeture.
 * Le serveur PostgreSQL n'écoute que sur l'ordinateur (localhost) : il n'est jamais exposé au Wi-Fi.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const DATA = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), "data"));
const PG_DIR = path.join(DATA, "pgdata");
const PG_PORT = Number(process.env.NLA_PG_PORT || 5433);
const ICI = path.dirname(fileURLToPath(import.meta.url));
const log = (m: string) => console.log(`[${new Date().toISOString()}] ${m}`);

async function binaires(): Promise<{ pg_ctl: string; initdb: string }> {
  if (process.platform === "win32") return import("@embedded-postgres/windows-x64" as string);
  if (process.platform === "linux" && process.arch === "x64") return import("@embedded-postgres/linux-x64" as string);
  if (process.platform === "darwin") return import((process.arch === "arm64" ? "@embedded-postgres/darwin-arm64" : "@embedded-postgres/darwin-x64") as string);
  throw new Error(`Plate-forme non prise en charge : ${process.platform}/${process.arch}`);
}

/** Explique les codes d'erreur Windows les plus fréquents */
function diagnostic(code: number) {
  const c = code >>> 0;
  if (c === 0xc0000135 || c === 0xc000007b) return " – une bibliothèque Windows (Microsoft Visual C++ 2015-2022 x64) est manquante ou invalide. Installez « vc_redist.x64.exe » depuis le site de Microsoft, puis relancez NLA.";
  if (c === 0xc0000005) return " – accès refusé (antivirus ?)";
  return "";
}

/**
 * Lance un programme et attend sa FIN (événement « exit »).
 * Important sous Windows : « pg_ctl start » laisse PostgreSQL tourner en gardant les sorties héritées ouvertes ;
 * attendre leur fermeture (« close ») bloquerait indéfiniment. Avec sansSortie, aucune sortie n'est héritée.
 */
function executer(bin: string, args: string[], timeoutMs = 120000, sansSortie = false): Promise<{ code: number; sortie: string }> {
  return new Promise((resolve) => {
    let fini = false;
    let sortie = "";
    const terminer = (code: number, extra = "") => {
      if (fini) return;
      fini = true;
      clearTimeout(t);
      setTimeout(() => resolve({ code, sortie: sortie + extra }), 200);
    };
    const p = spawn(bin, args, {
      windowsHide: true, detached: false,
      stdio: sansSortie ? ["ignore", "ignore", "ignore"] : ["ignore", "pipe", "pipe"],
      env: { ...process.env, LC_MESSAGES: "C" },
    });
    p.stdout?.on("data", (d) => (sortie += d));
    p.stderr?.on("data", (d) => (sortie += d));
    const t = setTimeout(() => { try { p.kill(); } catch { /* ignore */ } terminer(1, `\nDélai dépassé (${Math.round(timeoutMs / 1000)} s)`); }, timeoutMs);
    p.on("exit", (code) => terminer(code ?? 1));
    p.on("error", (e) => terminer(1, e.message));
  });
}

/** Dernières lignes d'un fichier journal (diagnostic) */
function finJournal(f: string, n = 15) {
  try { return fs.readFileSync(f, "utf8").trim().split(/\r?\n/).slice(-n).join("\n"); } catch { return ""; }
}

function motDePassePg() {
  const f = path.join(DATA, ".pg_secret");
  if (fs.existsSync(f)) return fs.readFileSync(f, "utf8").trim();
  const mdp = crypto.randomBytes(24).toString("hex");
  fs.writeFileSync(f, mdp, { mode: 0o600 });
  return mdp;
}

export async function demarrerPostgres() {
  fs.mkdirSync(DATA, { recursive: true });
  log(`NLA – démarrage (données : ${DATA}, Node ${process.version}, ${process.platform}/${process.arch})`);
  const { pg_ctl, initdb } = await binaires();
  const mdp = motDePassePg();

  if (!fs.existsSync(path.join(PG_DIR, "PG_VERSION"))) {
    log("Première utilisation : création de la base de données…");
    const pw = path.join(DATA, ".pwfile");
    fs.writeFileSync(pw, mdp + "\n", { mode: 0o600 });
    const r = await executer(initdb, ["-D", PG_DIR, "-U", "postgres", "--pwfile=" + pw, "--auth=scram-sha-256", "--encoding=UTF8", "--locale=C"], 600000);
    fs.rmSync(pw, { force: true });
    if (r.code !== 0) throw new Error(`Création de la base impossible (initdb, code ${r.code >>> 0})${diagnostic(r.code)}\n${r.sortie}`);
  }

  const etat = await executer(pg_ctl, ["status", "-D", PG_DIR], 30000);
  if (etat.code !== 0) {
    log("Démarrage de PostgreSQL…");
    const journalPg = path.join(DATA, "postgres.log");
    const r = await executer(pg_ctl, ["start", "-D", PG_DIR, "-w", "-t", "120", "-l", journalPg,
      "-o", `-p ${PG_PORT} -c listen_addresses=localhost`], 150000, true);
    const ok = r.code === 0 || (await executer(pg_ctl, ["status", "-D", PG_DIR], 30000)).code === 0;
    if (!ok) throw new Error(`PostgreSQL n'a pas démarré (code ${r.code >>> 0})${diagnostic(r.code)}${r.sortie}\n--- postgres.log ---\n${finJournal(journalPg)}`);
    log("PostgreSQL démarré");
  } else log("PostgreSQL déjà démarré");

  const pg = (await import("pg")).default;
  const c = new pg.Client({ host: "localhost", port: PG_PORT, user: "postgres", password: mdp, database: "postgres" });
  await c.connect();
  const ex = await c.query("SELECT 1 FROM pg_database WHERE datname = 'nla_db'");
  if (!ex.rowCount) { await c.query("CREATE DATABASE nla_db ENCODING 'UTF8' TEMPLATE template0"); log("Base nla_db créée"); }
  await c.end();

  process.env.DATABASE_URL = `postgresql://postgres:${mdp}@localhost:${PG_PORT}/nla_db?schema=public`;
  return {
    arreter: async () => {
      log("Arrêt de PostgreSQL…");
      await executer(pg_ctl, ["stop", "-D", PG_DIR, "-m", "fast", "-w", "-t", "60"], 90000, true);
    },
  };
}

async function principal() {
  const pg = await demarrerPostgres();
  const { migrer } = await import("./outils/migrer.ts");
  const migrations = [path.resolve(ICI, "..", "..", "prisma", "migrations"), path.resolve(ICI, "..", "prisma", "migrations")].find((d) => fs.existsSync(d))!;
  await migrer(migrations, process.env.DATABASE_URL, log);
  const { seed } = await import("../prisma/seed.ts");
  await seed({ silencieux: false });
  (globalThis as { __nlaAvantSortie?: () => Promise<void> }).__nlaAvantSortie = pg.arreter;
  await import("./main.ts");
}

principal().catch(async (e) => {
  const msg = `Démarrage impossible : ${(e as Error)?.message ?? e}`;
  console.error(`[${new Date().toISOString()}] ${msg}`);
  try { fs.writeFileSync(path.join(DATA, "erreur-demarrage.txt"), msg); } catch { /* ignore */ }
  // Petit serveur de secours : l'écran de démarrage de l'application affiche la cause exacte
  const http = await import("node:http");
  const srv = http.createServer((req, res) => {
    if (req.method === "POST" && req.url === "/api/systeme/arret") { res.end("{}"); setTimeout(() => process.exit(1), 100); return; }
    res.writeHead(503, { "Content-Type": "application/json; charset=utf-8", "Access-Control-Allow-Origin": "*" });
    res.end(JSON.stringify({ ok: false, erreur: msg.slice(0, 3000) }));
  });
  srv.on("error", () => process.exit(1));
  srv.listen(Number(process.env.PORT || 3000), "127.0.0.1");
  setTimeout(() => process.exit(1), 30 * 60000);
});

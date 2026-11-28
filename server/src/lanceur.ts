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

function executer(bin: string, args: string[], timeoutMs = 120000): Promise<{ code: number; sortie: string }> {
  return new Promise((resolve) => {
    const p = spawn(bin, args, { windowsHide: true, env: { ...process.env, LC_MESSAGES: "C" } });
    let sortie = "";
    p.stdout.on("data", (d) => (sortie += d));
    p.stderr.on("data", (d) => (sortie += d));
    const t = setTimeout(() => p.kill(), timeoutMs);
    p.on("close", (code) => { clearTimeout(t); resolve({ code: code ?? 1, sortie }); });
    p.on("error", (e) => { clearTimeout(t); resolve({ code: 1, sortie: e.message }); });
  });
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
  const { pg_ctl, initdb } = await binaires();
  const mdp = motDePassePg();

  if (!fs.existsSync(path.join(PG_DIR, "PG_VERSION"))) {
    log("Première utilisation : création de la base de données…");
    const pw = path.join(DATA, ".pwfile");
    fs.writeFileSync(pw, mdp + "\n", { mode: 0o600 });
    const r = await executer(initdb, ["-D", PG_DIR, "-U", "postgres", "--pwfile=" + pw, "--auth=scram-sha-256", "--encoding=UTF8", "--locale=C"]);
    fs.rmSync(pw, { force: true });
    if (r.code !== 0) throw new Error("initdb a échoué : " + r.sortie);
  }

  const etat = await executer(pg_ctl, ["status", "-D", PG_DIR]);
  if (etat.code !== 0) {
    log("Démarrage de PostgreSQL…");
    const r = await executer(pg_ctl, ["start", "-D", PG_DIR, "-w", "-t", "90", "-l", path.join(DATA, "postgres.log"),
      "-o", `-p ${PG_PORT} -c listen_addresses=localhost`]);
    if (r.code !== 0) throw new Error("PostgreSQL n'a pas démarré : " + r.sortie + "\nVoir " + path.join(DATA, "postgres.log"));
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
      await executer(pg_ctl, ["stop", "-D", PG_DIR, "-m", "fast", "-w", "-t", "60"]);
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

principal().catch((e) => { console.error("Démarrage impossible :", e); process.exit(1); });

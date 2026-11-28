import fs from "node:fs";
import path from "node:path";
import https from "node:https";
import { buildApp } from "./app.ts";
import { config } from "./config.ts";
import { prisma } from "./db.ts";
import { adressesLocales } from "./modules/parametres.ts";
import { demarrerPlanificateur } from "./services/sauvegarde.ts";

async function certificat() {
  const dir = path.join(config.dataDir, "certs");
  const key = path.join(dir, "cle.pem"), cert = path.join(dir, "certificat.pem");
  if (!fs.existsSync(key) || !fs.existsSync(cert)) {
    fs.mkdirSync(dir, { recursive: true });
    const selfsigned = (await import("selfsigned")).default;
    const ips = adressesLocales().map((a) => ({ type: 7, ip: a.adresse }));
    const pems = await selfsigned.generate([{ name: "commonName", value: "NLA MANAGEMENT SYSTEM" }], {
      keySize: 2048, days: 3650, algorithm: "sha256",
      extensions: [{ name: "subjectAltName", altNames: [{ type: 2, value: "localhost" }, { type: 7, ip: "127.0.0.1" }, ...ips] }],
    } as never);
    fs.writeFileSync(key, pems.private, { mode: 0o600 });
    fs.writeFileSync(cert, pems.cert);
  }
  return { key: fs.readFileSync(key), cert: fs.readFileSync(cert) };
}

async function main() {
  const app = await buildApp({ logger: { level: "info", file: path.join(config.dataDir, "serveur.log") } as never });
  await prisma.$queryRaw`SELECT 1`;
  await app.listen({ host: config.host, port: config.port });

  if (config.httpsPort) {
    try {
      const appS = await buildApp({ logger: false, https: await certificat() } as never);
      await appS.listen({ host: config.host, port: config.httpsPort });
    } catch (e) { console.error("HTTPS non démarré :", (e as Error).message); }
  }
  demarrerPlanificateur((m) => app.log.info(m));

  console.log("\n  NLA MANAGEMENT SYSTEM – serveur local démarré");
  console.log(`  Sur cet ordinateur : http://localhost:${config.port}`);
  for (const a of adressesLocales()) {
    console.log(`  Téléphones (Wi-Fi) : http://${a.adresse}:${config.port}${config.httpsPort ? `   |   https://${a.adresse}:${config.httpsPort} (localisation GPS)` : ""}`);
  }
  const stop = async () => { await app.close(); await prisma.$disconnect(); process.exit(0); };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}

main().catch((e) => { console.error("Démarrage impossible :", e); process.exit(1); });

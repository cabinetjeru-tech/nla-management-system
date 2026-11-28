/**
 * Applique les migrations SQL (prisma/migrations/*) sans le moteur binaire de Prisma.
 * Compatible avec la table _prisma_migrations : `prisma migrate status` reste cohérent.
 * Utilisé par l'installateur Windows : node dist/src/outils/migrer.js
 */
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import pg from "pg";

export async function migrer(dossier: string, url = process.env.DATABASE_URL ?? "", log = console.log) {
  const u = new URL(url); u.searchParams.delete("schema");
  const client = new pg.Client({ connectionString: u.toString() });
  await client.connect();
  try {
    await client.query(`CREATE TABLE IF NOT EXISTS "_prisma_migrations" ("id" VARCHAR(36) PRIMARY KEY NOT NULL, "checksum" VARCHAR(64) NOT NULL, "finished_at" TIMESTAMPTZ, "migration_name" VARCHAR(255) NOT NULL, "logs" TEXT, "rolled_back_at" TIMESTAMPTZ, "started_at" TIMESTAMPTZ NOT NULL DEFAULT now(), "applied_steps_count" INTEGER NOT NULL DEFAULT 0)`);
    const faites = new Set((await client.query(`SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`)).rows.map((r) => r.migration_name));
    const noms = fs.readdirSync(dossier).filter((d) => fs.existsSync(path.join(dossier, d, "migration.sql"))).sort();
    let n = 0;
    for (const nom of noms) {
      if (faites.has(nom)) continue;
      const sql = fs.readFileSync(path.join(dossier, nom, "migration.sql"), "utf8");
      const checksum = crypto.createHash("sha256").update(sql).digest("hex");
      const id = crypto.randomUUID();
      await client.query("BEGIN");
      try {
        await client.query(`INSERT INTO "_prisma_migrations" (id, checksum, migration_name, started_at) VALUES ($1, $2, $3, now())`, [id, checksum, nom]);
        await client.query(sql);
        await client.query(`UPDATE "_prisma_migrations" SET finished_at = now(), applied_steps_count = 1 WHERE id = $1`, [id]);
        await client.query("COMMIT");
        log(`✔ Migration appliquée : ${nom}`); n++;
      } catch (e) { await client.query("ROLLBACK"); throw new Error(`Migration ${nom} : ${(e as Error).message}`); }
    }
    log(n ? `${n} migration(s) appliquée(s)` : "Base de données déjà à jour");
  } finally { await client.end(); }
}

if (process.argv[1]?.endsWith("migrer.js") || process.argv[1]?.endsWith("migrer.ts")) {
  const dossier = process.argv[2] ?? path.join(process.cwd(), "prisma", "migrations");
  migrer(dossier).then(async () => {
    if (process.argv.includes("--initialiser")) {
      const { seed } = await import("../../prisma/seed.ts");
      await seed();
      const { prisma } = await import("../db.ts");
      await prisma.$disconnect();
    }
  }).catch((e) => { console.error("ÉCHEC :", e.message); process.exit(1); });
}

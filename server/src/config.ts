import "dotenv/config";
import path from "node:path";
import fs from "node:fs";
import crypto from "node:crypto";

const dataDir = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), "data"));
fs.mkdirSync(dataDir, { recursive: true });

function jwtSecret(): string {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 16) return process.env.JWT_SECRET;
  // Génère et conserve un secret local si absent (installation sans configuration manuelle)
  const f = path.join(dataDir, ".jwt_secret");
  if (fs.existsSync(f)) return fs.readFileSync(f, "utf8").trim();
  const s = crypto.randomBytes(48).toString("hex");
  fs.writeFileSync(f, s, { mode: 0o600 });
  return s;
}

export const config = {
  databaseUrl: process.env.DATABASE_URL || "",
  jwtSecret: jwtSecret(),
  host: process.env.HOST || "0.0.0.0",
  port: Number(process.env.PORT || 3000),
  httpsPort: process.env.HTTPS_PORT === "0" ? 0 : Number(process.env.HTTPS_PORT || 3443),
  dataDir,
  backupDir: path.join(dataDir, "sauvegardes"),
  backupDirSecondaire: process.env.BACKUP_DIR_SECONDAIRE || "",
  pgBinDir: process.env.PG_BIN_DIR || "",
  webDist: path.resolve(process.env.WEB_DIST || path.join(process.cwd(), "..", "web", "dist")),
  sessionDuree: process.env.SESSION_DUREE || "12h",
  isTest: process.env.NODE_ENV === "test",
};

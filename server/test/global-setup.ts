import { execSync } from "node:child_process";

export default function setup() {
  const url = process.env.TEST_DATABASE_URL ?? "postgresql://nla:nla_dev_pwd@localhost:5432/nla_test?schema=public";
  if (!url.includes("test")) throw new Error("La base de test doit contenir « test » dans son nom");
  execSync("npx prisma migrate reset --force", { env: { ...process.env, DATABASE_URL: url, PRISMA_USER_CONSENT_FOR_DANGEROUS_AI_ACTION: "yes" }, stdio: "pipe" });
}

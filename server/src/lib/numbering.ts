import type { Db } from "../db.ts";

/** Numérotation atomique par préfixe et par année : INT-2026-00001 */
export async function nextNumero(db: Db, prefixe: string, date = new Date()): Promise<string> {
  const annee = date.getFullYear();
  const rows = await db.$queryRaw<{ valeur: number }[]>`
    INSERT INTO compteurs (cle, annee, valeur) VALUES (${prefixe}, ${annee}, 1)
    ON CONFLICT (cle, annee) DO UPDATE SET valeur = compteurs.valeur + 1
    RETURNING valeur`;
  const n = rows[0].valeur;
  return `${prefixe}-${annee}-${String(n).padStart(5, "0")}`;
}

const ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
/** Code ticket court lisible (sans 0/O/1/I) */
export function codeTicket(len = 6): string {
  let s = "";
  for (let i = 0; i < len; i++) s += ALPHA[Math.floor(Math.random() * ALPHA.length)];
  return s;
}

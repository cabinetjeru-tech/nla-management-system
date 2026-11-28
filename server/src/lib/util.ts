import { z } from "zod";
import { badRequest } from "./errors.ts";

export function parse<T extends z.ZodTypeAny>(schema: T, data: unknown): z.infer<T> {
  const r = schema.safeParse(data);
  if (!r.success) {
    const msg = r.error.issues.map((i) => `${i.path.join(".") || "donnée"} : ${i.message}`).join(" ; ");
    throw badRequest(`Données invalides – ${msg}`, r.error.issues);
  }
  return r.data;
}

export const round3 = (n: number) => Math.round(n * 1000) / 1000;

/** Bornes de période [debut, fin[ à partir de chaînes AAAA-MM-JJ (heure locale du serveur) */
export function periode(q: { debut?: string; fin?: string }, defautJours = 30) {
  const fin = q.fin ? new Date(q.fin + "T00:00:00") : new Date();
  const finExcl = new Date(fin.getFullYear(), fin.getMonth(), fin.getDate() + 1);
  const debut = q.debut ? new Date(q.debut + "T00:00:00") : new Date(finExcl.getTime() - defautJours * 86400000);
  if (isNaN(debut.getTime()) || isNaN(finExcl.getTime())) throw badRequest("Période invalide");
  return { debut, fin: finExcl };
}

export const startOfDay = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const startOfMonth = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), 1);
export const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const pageQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  taille: z.coerce.number().int().min(1).max(500).default(50),
  q: z.string().trim().optional(),
});
export const skipTake = (p: { page: number; taille: number }) => ({ skip: (p.page - 1) * p.taille, take: p.taille });

export const optStr = z.string().trim().max(2000).optional().nullable().transform((v) => (v ? v : null));
export const montant = z.coerce.number().int("Montant entier en FCFA").min(0);
export const MODES = ["ESPECES", "ORANGE_MONEY", "MOOV_MONEY", "VIREMENT", "AUTRE"] as const;

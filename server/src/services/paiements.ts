import type { FastifyRequest } from "fastify";
import type { Tx } from "../db.ts";
import { nextNumero } from "../lib/numbering.ts";
import { badRequest } from "../lib/errors.ts";
import { audit } from "../lib/audit.ts";

export type Mode = "ESPECES" | "ORANGE_MONEY" | "MOOV_MONEY" | "VIREMENT" | "AUTRE";
export type CatRecette = "LAVAGE_MOBILE" | "LAVERIE_FIXE" | "REPASSAGE" | "COMMERCE_PRODUITS" | "VENTE_MATERIELS" | "AUTRES";

export async function caisseOuverte(tx: Tx) {
  return tx.caisse.findFirst({ where: { statut: "OUVERTE" }, orderBy: { dateOuverture: "desc" } });
}

/**
 * Enregistre un paiement, le rattache à la caisse ouverte (s'il y en a une)
 * et crée le mouvement de caisse correspondant. Retourne le paiement.
 */
export async function enregistrerPaiement(
  tx: Tx, req: FastifyRequest | null,
  p: {
    clientId?: string | null; interventionId?: string; commandeId?: string; venteId?: string;
    activite: "MOBILE" | "SIEGE" | "COMMERCE"; categorieRecette: CatRecette;
    montant: number; mode: Mode; reference?: string | null; libelle: string;
  },
) {
  if (!Number.isInteger(p.montant) || p.montant <= 0) throw badRequest("Le montant du paiement doit être un entier positif");
  const caisse = await caisseOuverte(tx);
  const paiement = await tx.paiement.create({
    data: {
      numeroRecu: await nextNumero(tx, "REC"),
      clientId: p.clientId ?? null, interventionId: p.interventionId, commandeId: p.commandeId, venteId: p.venteId,
      activite: p.activite, categorieRecette: p.categorieRecette, montant: p.montant, mode: p.mode,
      reference: p.reference ?? null, caisseId: caisse?.id ?? null, encaisseParId: req?.user?.id ?? null,
    },
  });
  if (caisse) {
    await tx.mouvementCaisse.create({
      data: {
        caisseId: caisse.id, type: "ENCAISSEMENT", montant: p.montant, mode: p.mode,
        libelle: `${p.libelle} – reçu ${paiement.numeroRecu}`, paiementId: paiement.id, utilisateurId: req?.user?.id ?? null,
      },
    });
  }
  await audit(req, "ENCAISSEMENT", "paiement", paiement.id, { montant: p.montant, mode: p.mode, recu: paiement.numeroRecu }, tx);
  return paiement;
}

export const paiementBody = {
  montant: (z: typeof import("zod").z) => z.coerce.number().int().positive("Montant positif requis"),
};

/** Annule un paiement : contre-passation en caisse et mise à jour du montant payé de l'opération liée. */
export async function annulerPaiement(tx: Tx, req: FastifyRequest | null, id: string, motif: string) {
  const p = await tx.paiement.findUnique({ where: { id } });
  if (!p) throw badRequest("Paiement introuvable");
  if (p.annule) throw badRequest("Paiement déjà annulé");
  await tx.paiement.update({ where: { id }, data: { annule: true, motifAnnulation: motif } });
  if (p.interventionId) {
    const it = await tx.interventionMobile.update({ where: { id: p.interventionId }, data: { montantPaye: { decrement: p.montant } } });
    if (it.statut === "PAIEMENT_EFFECTUE" && it.montantPaye < it.montantTotal)
      await tx.interventionMobile.update({ where: { id: it.id }, data: { statut: "LAVAGE_TERMINE" } });
  }
  if (p.commandeId) await tx.commandeLaverie.update({ where: { id: p.commandeId }, data: { montantPaye: { decrement: p.montant } } });
  if (p.venteId) await tx.vente.update({ where: { id: p.venteId }, data: { montantPaye: { decrement: p.montant } } });
  const caisse = await caisseOuverte(tx);
  if (p.caisseId && caisse) {
    await tx.mouvementCaisse.create({
      data: { caisseId: caisse.id, type: "DECAISSEMENT", montant: p.montant, mode: p.mode, libelle: `Annulation reçu ${p.numeroRecu} : ${motif}`, paiementId: p.id, utilisateurId: req?.user?.id ?? null },
    });
  }
  await audit(req, "ANNULATION_PAIEMENT", "paiement", id, { montant: p.montant, recu: p.numeroRecu, motif }, tx);
}

import type { Tx } from "../db.ts";
import { badRequest } from "../lib/errors.ts";
import { round3 } from "../lib/util.ts";

type TypeMvt = "ENTREE" | "SORTIE" | "VENTE" | "CONSOMMATION" | "INVENTAIRE" | "AJUSTEMENT" | "ANNULATION_VENTE";

/** Applique un mouvement de stock signé de manière atomique ; refuse un stock négatif. */
export async function mouvementStock(tx: Tx, p: {
  produitId: string; type: TypeMvt; quantite: number; motif?: string | null; coutUnitaire?: number | null;
  venteId?: string; fournisseurId?: string | null; utilisateurId?: string | null;
}) {
  const q = round3(p.quantite);
  if (q === 0) throw badRequest("Quantité nulle");
  const prod = await tx.produit.update({ where: { id: p.produitId }, data: { stockActuel: { increment: q } } });
  const apres = round3(prod.stockActuel);
  if (apres < 0) throw badRequest(`Stock insuffisant pour « ${prod.nom} » (disponible : ${round3(apres - q)} ${prod.unite})`);
  if (apres !== prod.stockActuel) await tx.produit.update({ where: { id: prod.id }, data: { stockActuel: apres } });
  await tx.mouvementStock.create({
    data: {
      produitId: p.produitId, type: p.type, quantite: q, stockAvant: round3(apres - q), stockApres: apres,
      motif: p.motif ?? null, coutUnitaire: p.coutUnitaire ?? null, venteId: p.venteId, fournisseurId: p.fournisseurId ?? null,
      utilisateurId: p.utilisateurId ?? null,
    },
  });
  return prod;
}

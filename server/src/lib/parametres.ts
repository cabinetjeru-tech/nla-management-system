import { prisma } from "../db.ts";

export const PARAMETRES_DEFAUT = {
  entreprise: {
    nom: "NOUVELLE LAVERIE AFRICAINE",
    sousTitre: "MANAGEMENT SYSTEM",
    slogan: "L'INNOVATION AFRICAINE AU SERVICE DE LA PROPRETÉ.",
    telephone: "+226 73 12 26 12",
    adresse: "",
    ville: "",
    ifu: "",
    rccm: "",
    piedDePage: "Merci de votre confiance !",
  },
  mobile: {
    prixVetementOrdinaire: 50,
    fraisDeplacementActifs: false,
    fraisDeplacementDefaut: 0,
    dureeIndicativeMinutes: 40,
  },
  siege: {
    delaiRetraitJours: 2,
  },
  sauvegarde: {
    active: true,
    heure: "20:00",
    conserverNombre: 30,
    dossierSecondaire: "",
  },
};
export type Parametres = typeof PARAMETRES_DEFAUT;

export async function lireParametres(): Promise<Parametres> {
  const rows = await prisma.parametre.findMany();
  const out = structuredClone(PARAMETRES_DEFAUT) as Record<string, Record<string, unknown>>;
  for (const r of rows) {
    if (r.cle in out && r.valeur && typeof r.valeur === "object") out[r.cle] = { ...out[r.cle], ...(r.valeur as object) };
  }
  return out as unknown as Parametres;
}

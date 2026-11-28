export const fcfa = (n: number | null | undefined) =>
  n === null || n === undefined ? "—" : `${Math.round(n).toLocaleString("fr-FR").replace(/ | /g, " ")} FCFA`;
export const nombre = (n: number | null | undefined) => (n === null || n === undefined ? "—" : n.toLocaleString("fr-FR"));
export const date = (d?: string | Date | null) => (d ? new Date(d).toLocaleDateString("fr-FR") : "—");
export const dateHeure = (d?: string | Date | null) =>
  d ? new Date(d).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";
export const heure = (d?: string | Date | null) => (d ? new Date(d).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : "—");
export const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const pourInputDateTime = (d?: string | Date | null) => {
  if (!d) return "";
  const x = new Date(d);
  return `${ymd(x)}T${String(x.getHours()).padStart(2, "0")}:${String(x.getMinutes()).padStart(2, "0")}`;
};
export function ilYa(d?: string | Date | null) {
  if (!d) return "jamais";
  const s = (Date.now() - new Date(d).getTime()) / 1000;
  if (s < 60) return "à l'instant";
  if (s < 3600) return `il y a ${Math.floor(s / 60)} min`;
  if (s < 86400) return `il y a ${Math.floor(s / 3600)} h`;
  return `il y a ${Math.floor(s / 86400)} j`;
}
export const nomClient = (c?: { nom: string; prenom?: string | null } | null) => (c ? `${c.prenom ?? ""} ${c.nom}`.trim() : "Client comptoir");

export const L: Record<string, string> = {
  ESPECES: "Espèces", ORANGE_MONEY: "Orange Money", MOOV_MONEY: "Moov Money", VIREMENT: "Virement", AUTRE: "Autre",
  MOBILE: "Laverie mobile", SIEGE: "Siège (laverie & pressing)", COMMERCE: "Commerce", GENERAL: "Général / commun",
  LAVAGE_MOBILE: "Lavage mobile", LAVERIE_FIXE: "Laverie fixe", REPASSAGE: "Repassage", COMMERCE_PRODUITS: "Commerce de produits", VENTE_MATERIELS: "Vente de matériels", AUTRES: "Autres recettes",
  NOUVELLE_DEMANDE: "Nouvelle demande", A_CONFIRMER: "À confirmer", CONFIRMEE: "Confirmée", AGENT_AFFECTE: "Agent affecté", EN_DEPLACEMENT: "En déplacement",
  ARRIVE_CHEZ_CLIENT: "Arrivé chez le client", LAVAGE_EN_COURS: "Lavage en cours", LAVAGE_TERMINE: "Lavage terminé", PAIEMENT_EFFECTUE: "Paiement effectué",
  CLOTUREE: "Clôturée", ANNULEE: "Annulée",
  RECU: "Reçu", EN_ATTENTE: "En attente", EN_LAVAGE: "En lavage", EN_SECHAGE: "En séchage", EN_REPASSAGE: "En repassage", EN_PLIAGE: "En pliage",
  PRET: "Prêt à récupérer", LIVRE: "Livré", ANNULE: "Annulé",
  RECEPTION: "Réception", TRI: "Tri", LAVAGE: "Lavage", SECHAGE: "Séchage", PLIAGE: "Pliage", CONTROLE_QUALITE: "Contrôle qualité", PREPARATION: "Préparation", REMISE_CLIENT: "Remise au client",
  SALAIRES: "Salaires", CARBURANT: "Carburant", ENTRETIEN_TRICYCLES: "Entretien des tricycles", ENTRETIEN_MACHINES: "Entretien des machines", PRODUITS_LAVAGE: "Produits de lavage",
  ELECTRICITE: "Électricité", EAU_SIEGE: "Eau du siège", LOYER: "Loyer", TELEPHONE: "Téléphone", TRANSPORT: "Transport", COMMUNICATION: "Communication", ACHAT_MARCHANDISES: "Achat de marchandises",
  OPERATIONNEL: "Opérationnel", EN_MAINTENANCE: "En maintenance", EN_PANNE: "En panne", HORS_SERVICE: "Hors service",
  MANUELLE: "Saisie manuelle", TELEPHONE_AGENT: "Téléphone de l'agent", DISPOSITIF_GPS: "Dispositif GPS",
  CONSOMMATION_INTERNE: "Consommation interne", VENTE: "Destiné à la vente", PRODUIT: "Produit", MATERIEL: "Matériel",
  ENTREE: "Entrée", SORTIE: "Sortie", CONSOMMATION: "Consommation", INVENTAIRE: "Inventaire", AJUSTEMENT: "Ajustement", ANNULATION_VENTE: "Annulation de vente",
  OUVERTE: "Ouverte", EN_COURS: "En cours", RESOLUE: "Résolue", REJETEE: "Rejetée",
  ACTIF: "Actif", SUSPENDU: "Suspendu", PARTI: "Parti", DUE: "Due", PAYEE: "Payée",
  BROUILLON: "Brouillon", ENVOYE: "Envoyé", ACCEPTE: "Accepté", REFUSE: "Refusé",
  AUTOMATIQUE: "Automatique", MANUELLE_S: "Manuelle", AVANT_RESTAURATION: "Avant restauration", REUSSIE: "Réussie", ECHOUEE: "Échouée",
};
export const lib = (k?: string | null) => (k ? L[k] ?? k : "—");
export const MODES = ["ESPECES", "ORANGE_MONEY", "MOOV_MONEY", "VIREMENT", "AUTRE"];
export const CATEGORIES_DEPENSE = ["SALAIRES", "CARBURANT", "ENTRETIEN_TRICYCLES", "ENTRETIEN_MACHINES", "PRODUITS_LAVAGE", "ELECTRICITE", "EAU_SIEGE", "LOYER", "TELEPHONE", "TRANSPORT", "COMMUNICATION", "ACHAT_MARCHANDISES", "AUTRES"];

export const couleurStatut = (s: string): string => {
  if (["ANNULEE", "ANNULE", "REJETEE", "EN_PANNE", "HORS_SERVICE", "ECHOUEE", "PARTI"].includes(s)) return "red";
  if (["CLOTUREE", "LIVRE", "RESOLUE", "OPERATIONNEL", "REUSSIE", "PAYEE", "ACTIF", "ACCEPTE", "VALIDEE"].includes(s)) return "green";
  if (["PRET", "PAIEMENT_EFFECTUE", "LAVAGE_TERMINE"].includes(s)) return "gold";
  if (["NOUVELLE_DEMANDE", "A_CONFIRMER", "OUVERTE", "RECU", "EN_ATTENTE", "BROUILLON", "DUE"].includes(s)) return "blue";
  return "gray";
};

export const L: Record<string, string> = {
  ESPECES: "Espèces", ORANGE_MONEY: "Orange Money", MOOV_MONEY: "Moov Money", VIREMENT: "Virement", AUTRE: "Autre",
  MOBILE: "Laverie mobile", SIEGE: "Laverie & pressing (siège)", COMMERCE: "Commerce", GENERAL: "Général / commun",
  LAVAGE_MOBILE: "Lavage mobile", LAVERIE_FIXE: "Laverie fixe", REPASSAGE: "Repassage", COMMERCE_PRODUITS: "Commerce de produits",
  VENTE_MATERIELS: "Vente de matériels", AUTRES: "Autres",
  NOUVELLE_DEMANDE: "Nouvelle demande", A_CONFIRMER: "À confirmer", CONFIRMEE: "Confirmée", AGENT_AFFECTE: "Agent affecté",
  EN_DEPLACEMENT: "En déplacement", ARRIVE_CHEZ_CLIENT: "Arrivé chez le client", LAVAGE_EN_COURS: "Lavage en cours",
  LAVAGE_TERMINE: "Lavage terminé", PAIEMENT_EFFECTUE: "Paiement effectué", CLOTUREE: "Intervention clôturée", ANNULEE: "Annulée",
  RECU: "Reçu", EN_ATTENTE: "En attente", EN_LAVAGE: "En lavage", EN_SECHAGE: "En séchage", EN_REPASSAGE: "En repassage",
  EN_PLIAGE: "En pliage", PRET: "Prêt à récupérer", LIVRE: "Livré", ANNULE: "Annulé",
  RECEPTION: "Réception", TRI: "Tri", LAVAGE: "Lavage", SECHAGE: "Séchage", PLIAGE: "Pliage", CONTROLE_QUALITE: "Contrôle qualité",
  PREPARATION: "Préparation", REMISE_CLIENT: "Remise au client",
  SALAIRES: "Salaires", CARBURANT: "Carburant", ENTRETIEN_TRICYCLES: "Entretien des tricycles", ENTRETIEN_MACHINES: "Entretien des machines",
  PRODUITS_LAVAGE: "Produits de lavage", ELECTRICITE: "Électricité", EAU_SIEGE: "Eau du siège", LOYER: "Loyer", TELEPHONE: "Téléphone",
  TRANSPORT: "Transport", COMMUNICATION: "Communication", ACHAT_MARCHANDISES: "Achat de marchandises",
};
export const lib = (k: string | null | undefined) => (k ? L[k] ?? k : "—");

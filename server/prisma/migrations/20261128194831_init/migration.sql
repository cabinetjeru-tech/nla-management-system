-- CreateEnum
CREATE TYPE "Activite" AS ENUM ('MOBILE', 'SIEGE', 'COMMERCE', 'GENERAL');

-- CreateEnum
CREATE TYPE "ModePaiement" AS ENUM ('ESPECES', 'ORANGE_MONEY', 'MOOV_MONEY', 'VIREMENT', 'AUTRE');

-- CreateEnum
CREATE TYPE "StatutEmploye" AS ENUM ('ACTIF', 'SUSPENDU', 'PARTI');

-- CreateEnum
CREATE TYPE "EtatTricycle" AS ENUM ('OPERATIONNEL', 'EN_MAINTENANCE', 'EN_PANNE', 'HORS_SERVICE');

-- CreateEnum
CREATE TYPE "SourcePosition" AS ENUM ('MANUELLE', 'TELEPHONE_AGENT', 'DISPOSITIF_GPS');

-- CreateEnum
CREATE TYPE "ModeTarification" AS ENUM ('PAR_ARTICLE', 'SUR_DEVIS');

-- CreateEnum
CREATE TYPE "CategorieRecette" AS ENUM ('LAVAGE_MOBILE', 'LAVERIE_FIXE', 'REPASSAGE', 'COMMERCE_PRODUITS', 'VENTE_MATERIELS', 'AUTRES');

-- CreateEnum
CREATE TYPE "StatutIntervention" AS ENUM ('NOUVELLE_DEMANDE', 'A_CONFIRMER', 'CONFIRMEE', 'AGENT_AFFECTE', 'EN_DEPLACEMENT', 'ARRIVE_CHEZ_CLIENT', 'LAVAGE_EN_COURS', 'LAVAGE_TERMINE', 'PAIEMENT_EFFECTUE', 'CLOTUREE', 'ANNULEE');

-- CreateEnum
CREATE TYPE "TypeLigneIntervention" AS ENUM ('ORDINAIRE', 'PARTICULIER');

-- CreateEnum
CREATE TYPE "StatutCommande" AS ENUM ('RECU', 'EN_ATTENTE', 'EN_LAVAGE', 'EN_SECHAGE', 'EN_REPASSAGE', 'EN_PLIAGE', 'PRET', 'LIVRE', 'ANNULE');

-- CreateEnum
CREATE TYPE "EtapeCommande" AS ENUM ('RECEPTION', 'TRI', 'LAVAGE', 'SECHAGE', 'REPASSAGE', 'PLIAGE', 'CONTROLE_QUALITE', 'PREPARATION', 'REMISE_CLIENT');

-- CreateEnum
CREATE TYPE "TypeStock" AS ENUM ('CONSOMMATION_INTERNE', 'VENTE');

-- CreateEnum
CREATE TYPE "NatureProduit" AS ENUM ('PRODUIT', 'MATERIEL');

-- CreateEnum
CREATE TYPE "TypeMouvementStock" AS ENUM ('ENTREE', 'SORTIE', 'VENTE', 'CONSOMMATION', 'INVENTAIRE', 'AJUSTEMENT', 'ANNULATION_VENTE');

-- CreateEnum
CREATE TYPE "StatutVente" AS ENUM ('VALIDEE', 'ANNULEE');

-- CreateEnum
CREATE TYPE "StatutCaisse" AS ENUM ('OUVERTE', 'CLOTUREE');

-- CreateEnum
CREATE TYPE "TypeMouvementCaisse" AS ENUM ('ENCAISSEMENT', 'DECAISSEMENT');

-- CreateEnum
CREATE TYPE "CategorieDepense" AS ENUM ('SALAIRES', 'CARBURANT', 'ENTRETIEN_TRICYCLES', 'ENTRETIEN_MACHINES', 'PRODUITS_LAVAGE', 'ELECTRICITE', 'EAU_SIEGE', 'LOYER', 'TELEPHONE', 'TRANSPORT', 'COMMUNICATION', 'ACHAT_MARCHANDISES', 'AUTRES');

-- CreateEnum
CREATE TYPE "StatutCommission" AS ENUM ('DUE', 'PAYEE', 'ANNULEE');

-- CreateEnum
CREATE TYPE "StatutReclamation" AS ENUM ('OUVERTE', 'EN_COURS', 'RESOLUE', 'REJETEE');

-- CreateEnum
CREATE TYPE "TypeSauvegarde" AS ENUM ('AUTOMATIQUE', 'MANUELLE', 'AVANT_RESTAURATION');

-- CreateEnum
CREATE TYPE "StatutSauvegarde" AS ENUM ('REUSSIE', 'ECHOUEE');

-- CreateEnum
CREATE TYPE "StatutDevis" AS ENUM ('BROUILLON', 'ENVOYE', 'ACCEPTE', 'REFUSE');

-- CreateTable
CREATE TABLE "agences" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "adresse" TEXT,
    "telephone" TEXT,
    "principale" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "agences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "parametres" (
    "cle" TEXT NOT NULL,
    "valeur" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "parametres_pkey" PRIMARY KEY ("cle")
);

-- CreateTable
CREATE TABLE "compteurs" (
    "cle" TEXT NOT NULL,
    "annee" INTEGER NOT NULL,
    "valeur" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "compteurs_pkey" PRIMARY KEY ("cle","annee")
);

-- CreateTable
CREATE TABLE "roles" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "description" TEXT,
    "systeme" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permissions" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "libelle" TEXT NOT NULL,
    "module" TEXT NOT NULL,

    CONSTRAINT "permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role_permissions" (
    "roleId" TEXT NOT NULL,
    "permissionId" TEXT NOT NULL,

    CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("roleId","permissionId")
);

-- CreateTable
CREATE TABLE "utilisateurs" (
    "id" TEXT NOT NULL,
    "identifiant" TEXT NOT NULL,
    "nomComplet" TEXT NOT NULL,
    "motDePasseHash" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,
    "employeId" TEXT,
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "doitChangerMdp" BOOLEAN NOT NULL DEFAULT false,
    "versionJeton" INTEGER NOT NULL DEFAULT 0,
    "derniereConnexion" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "utilisateurs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "historique_connexions" (
    "id" TEXT NOT NULL,
    "utilisateurId" TEXT,
    "identifiant" TEXT NOT NULL,
    "succes" BOOLEAN NOT NULL,
    "motif" TEXT,
    "ip" TEXT,
    "agentUtilisateur" TEXT,
    "date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "historique_connexions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "historique_actions" (
    "id" TEXT NOT NULL,
    "utilisateurId" TEXT,
    "action" TEXT NOT NULL,
    "entite" TEXT NOT NULL,
    "entiteId" TEXT,
    "details" JSONB,
    "ip" TEXT,
    "date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "historique_actions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employes" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "prenom" TEXT NOT NULL,
    "telephone" TEXT,
    "adresse" TEXT,
    "fonction" TEXT NOT NULL,
    "dateRecrutement" TIMESTAMP(3),
    "typeContrat" TEXT,
    "salaire" INTEGER NOT NULL DEFAULT 0,
    "statut" "StatutEmploye" NOT NULL DEFAULT 'ACTIF',
    "estAgentMobile" BOOLEAN NOT NULL DEFAULT false,
    "zoneIntervention" TEXT,
    "planning" TEXT,
    "tauxCommission" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "agenceId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "supprimeLe" TIMESTAMP(3),

    CONSTRAINT "employes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clients" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "prenom" TEXT,
    "telephone" TEXT NOT NULL,
    "telephone2" TEXT,
    "quartier" TEXT,
    "adresse" TEXT,
    "pointRepere" TEXT,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "observations" TEXT,
    "dateInscription" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "supprimeLe" TIMESTAMP(3),

    CONSTRAINT "clients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tricycles" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "modele" TEXT,
    "fabricant" TEXT DEFAULT 'LAVATOR',
    "dateMiseService" TIMESTAMP(3),
    "etat" "EtatTricycle" NOT NULL DEFAULT 'OPERATIONNEL',
    "agentResponsableId" TEXT,
    "observations" TEXT,
    "agenceId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "supprimeLe" TIMESTAMP(3),

    CONSTRAINT "tricycles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gps_devices" (
    "id" TEXT NOT NULL,
    "tricycleId" TEXT,
    "identifiantDispositif" TEXT NOT NULL,
    "fournisseur" TEXT,
    "modele" TEXT,
    "protocole" TEXT,
    "apiDisponible" BOOLEAN NOT NULL DEFAULT false,
    "integrationActive" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "gps_devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "positions_gps" (
    "id" TEXT NOT NULL,
    "tricycleId" TEXT,
    "gpsDeviceId" TEXT,
    "interventionId" TEXT,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "precisionM" DOUBLE PRECISION,
    "source" "SourcePosition" NOT NULL,
    "horodatage" TIMESTAMP(3) NOT NULL,
    "recuLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "saisiParId" TEXT,
    "commentaire" TEXT,

    CONSTRAINT "positions_gps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "prestations" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "libelle" TEXT NOT NULL,
    "activite" "Activite" NOT NULL,
    "categorieRecette" "CategorieRecette" NOT NULL,
    "modeTarification" "ModeTarification" NOT NULL DEFAULT 'PAR_ARTICLE',
    "description" TEXT,
    "inclutLavage" BOOLEAN NOT NULL DEFAULT false,
    "inclutSechage" BOOLEAN NOT NULL DEFAULT false,
    "inclutRepassage" BOOLEAN NOT NULL DEFAULT false,
    "inclutPliage" BOOLEAN NOT NULL DEFAULT false,
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "ordre" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "prestations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tarifs" (
    "id" TEXT NOT NULL,
    "prestationId" TEXT NOT NULL,
    "article" TEXT NOT NULL,
    "prixUnitaire" INTEGER,
    "surDevis" BOOLEAN NOT NULL DEFAULT false,
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tarifs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "interventions_mobiles" (
    "id" TEXT NOT NULL,
    "numero" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "quartier" TEXT,
    "adresse" TEXT,
    "pointRepere" TEXT,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "dateDemande" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dateSouhaitee" TIMESTAMP(3),
    "nbVetementsEstime" INTEGER,
    "observations" TEXT,
    "agentId" TEXT,
    "tricycleId" TEXT,
    "statut" "StatutIntervention" NOT NULL DEFAULT 'NOUVELLE_DEMANDE',
    "nbVetementsOrdinaires" INTEGER NOT NULL DEFAULT 0,
    "nbTextilesParticuliers" INTEGER NOT NULL DEFAULT 0,
    "prixUnitaireOrdinaire" INTEGER NOT NULL DEFAULT 0,
    "montantOrdinaire" INTEGER NOT NULL DEFAULT 0,
    "montantParticulier" INTEGER NOT NULL DEFAULT 0,
    "fraisDeplacement" INTEGER NOT NULL DEFAULT 0,
    "remise" INTEGER NOT NULL DEFAULT 0,
    "motifRemise" TEXT,
    "montantTotal" INTEGER NOT NULL DEFAULT 0,
    "montantPaye" INTEGER NOT NULL DEFAULT 0,
    "heureDebut" TIMESTAMP(3),
    "heureFin" TIMESTAMP(3),
    "dateRealisation" TIMESTAMP(3),
    "observationsAgent" TEXT,
    "lingeRemis" BOOLEAN NOT NULL DEFAULT false,
    "agenceId" TEXT,
    "creeParId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "interventions_mobiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "details_interventions" (
    "id" TEXT NOT NULL,
    "interventionId" TEXT NOT NULL,
    "type" "TypeLigneIntervention" NOT NULL,
    "tarifId" TEXT,
    "designation" TEXT NOT NULL,
    "quantite" INTEGER NOT NULL,
    "prixUnitaire" INTEGER NOT NULL,
    "montant" INTEGER NOT NULL,

    CONSTRAINT "details_interventions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "statuts_interventions" (
    "id" TEXT NOT NULL,
    "interventionId" TEXT NOT NULL,
    "statut" "StatutIntervention" NOT NULL,
    "commentaire" TEXT,
    "utilisateurId" TEXT,
    "date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "statuts_interventions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "commandes_laverie" (
    "id" TEXT NOT NULL,
    "numero" TEXT NOT NULL,
    "ticket" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "dateDepot" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "datePrevueRetrait" TIMESTAMP(3),
    "agentId" TEXT,
    "statut" "StatutCommande" NOT NULL DEFAULT 'RECU',
    "montantBrut" INTEGER NOT NULL DEFAULT 0,
    "remise" INTEGER NOT NULL DEFAULT 0,
    "montantTotal" INTEGER NOT NULL DEFAULT 0,
    "montantPaye" INTEGER NOT NULL DEFAULT 0,
    "observations" TEXT,
    "dateRemise" TIMESTAMP(3),
    "agenceId" TEXT,
    "creeParId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "commandes_laverie_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "details_commandes" (
    "id" TEXT NOT NULL,
    "commandeId" TEXT NOT NULL,
    "prestationId" TEXT NOT NULL,
    "tarifId" TEXT,
    "article" TEXT NOT NULL,
    "quantite" INTEGER NOT NULL,
    "prixUnitaire" INTEGER NOT NULL,
    "montant" INTEGER NOT NULL,
    "observations" TEXT,

    CONSTRAINT "details_commandes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "etapes_traitement" (
    "id" TEXT NOT NULL,
    "commandeId" TEXT NOT NULL,
    "etape" "EtapeCommande" NOT NULL,
    "agentId" TEXT,
    "utilisateurId" TEXT,
    "commentaire" TEXT,
    "date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "etapes_traitement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "categories_produits" (
    "id" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "description" TEXT,

    CONSTRAINT "categories_produits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fournisseurs" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "telephone" TEXT,
    "adresse" TEXT,
    "email" TEXT,
    "observations" TEXT,
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fournisseurs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "produits" (
    "id" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "categorieId" TEXT,
    "typeStock" "TypeStock" NOT NULL,
    "nature" "NatureProduit" NOT NULL DEFAULT 'PRODUIT',
    "unite" TEXT NOT NULL DEFAULT 'unité',
    "prixAchat" INTEGER NOT NULL DEFAULT 0,
    "prixVente" INTEGER NOT NULL DEFAULT 0,
    "stockActuel" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "seuilAlerte" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "fournisseurId" TEXT,
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "produits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mouvements_stock" (
    "id" TEXT NOT NULL,
    "produitId" TEXT NOT NULL,
    "type" "TypeMouvementStock" NOT NULL,
    "quantite" DOUBLE PRECISION NOT NULL,
    "stockAvant" DOUBLE PRECISION NOT NULL,
    "stockApres" DOUBLE PRECISION NOT NULL,
    "coutUnitaire" INTEGER,
    "motif" TEXT,
    "venteId" TEXT,
    "fournisseurId" TEXT,
    "utilisateurId" TEXT,
    "date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mouvements_stock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ventes" (
    "id" TEXT NOT NULL,
    "numero" TEXT NOT NULL,
    "clientId" TEXT,
    "date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "montantBrut" INTEGER NOT NULL,
    "remise" INTEGER NOT NULL DEFAULT 0,
    "montantTotal" INTEGER NOT NULL,
    "coutAchat" INTEGER NOT NULL DEFAULT 0,
    "montantPaye" INTEGER NOT NULL DEFAULT 0,
    "statut" "StatutVente" NOT NULL DEFAULT 'VALIDEE',
    "observations" TEXT,
    "vendeurId" TEXT,
    "agenceId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ventes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "details_ventes" (
    "id" TEXT NOT NULL,
    "venteId" TEXT NOT NULL,
    "produitId" TEXT NOT NULL,
    "designation" TEXT NOT NULL,
    "quantite" DOUBLE PRECISION NOT NULL,
    "prixUnitaire" INTEGER NOT NULL,
    "prixAchat" INTEGER NOT NULL DEFAULT 0,
    "remise" INTEGER NOT NULL DEFAULT 0,
    "montant" INTEGER NOT NULL,

    CONSTRAINT "details_ventes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "devis" (
    "id" TEXT NOT NULL,
    "numero" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "activite" "Activite" NOT NULL,
    "objet" TEXT NOT NULL,
    "lignes" JSONB NOT NULL,
    "montantTotal" INTEGER NOT NULL,
    "validiteJours" INTEGER NOT NULL DEFAULT 15,
    "statut" "StatutDevis" NOT NULL DEFAULT 'BROUILLON',
    "observations" TEXT,
    "creeParId" TEXT,
    "date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "devis_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "paiements" (
    "id" TEXT NOT NULL,
    "numeroRecu" TEXT NOT NULL,
    "clientId" TEXT,
    "interventionId" TEXT,
    "commandeId" TEXT,
    "venteId" TEXT,
    "activite" "Activite" NOT NULL,
    "categorieRecette" "CategorieRecette" NOT NULL,
    "montant" INTEGER NOT NULL,
    "mode" "ModePaiement" NOT NULL,
    "reference" TEXT,
    "caisseId" TEXT,
    "encaisseParId" TEXT,
    "annule" BOOLEAN NOT NULL DEFAULT false,
    "motifAnnulation" TEXT,
    "date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "paiements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "caisses" (
    "id" TEXT NOT NULL,
    "numero" TEXT NOT NULL,
    "dateOuverture" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "soldeOuverture" INTEGER NOT NULL,
    "ouvertParId" TEXT,
    "dateCloture" TIMESTAMP(3),
    "soldeTheorique" INTEGER,
    "soldeReel" INTEGER,
    "ecart" INTEGER,
    "cloturePar" TEXT,
    "statut" "StatutCaisse" NOT NULL DEFAULT 'OUVERTE',
    "observations" TEXT,
    "agenceId" TEXT,

    CONSTRAINT "caisses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mouvements_caisse" (
    "id" TEXT NOT NULL,
    "caisseId" TEXT NOT NULL,
    "type" "TypeMouvementCaisse" NOT NULL,
    "montant" INTEGER NOT NULL,
    "mode" "ModePaiement" NOT NULL,
    "libelle" TEXT NOT NULL,
    "paiementId" TEXT,
    "depenseId" TEXT,
    "utilisateurId" TEXT,
    "date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mouvements_caisse_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "depenses" (
    "id" TEXT NOT NULL,
    "numero" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "categorie" "CategorieDepense" NOT NULL,
    "activite" "Activite" NOT NULL,
    "montant" INTEGER NOT NULL,
    "mode" "ModePaiement" NOT NULL,
    "beneficiaire" TEXT,
    "description" TEXT,
    "justificatif" TEXT,
    "caisseId" TEXT,
    "saisiParId" TEXT,
    "annule" BOOLEAN NOT NULL DEFAULT false,
    "motifAnnulation" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "depenses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "autres_recettes" (
    "id" TEXT NOT NULL,
    "numero" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "activite" "Activite" NOT NULL,
    "libelle" TEXT NOT NULL,
    "montant" INTEGER NOT NULL,
    "mode" "ModePaiement" NOT NULL,
    "saisiParId" TEXT,
    "annule" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "autres_recettes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "commissions" (
    "id" TEXT NOT NULL,
    "employeId" TEXT NOT NULL,
    "interventionId" TEXT,
    "commandeId" TEXT,
    "base" INTEGER NOT NULL,
    "taux" DOUBLE PRECISION NOT NULL,
    "montant" INTEGER NOT NULL,
    "statut" "StatutCommission" NOT NULL DEFAULT 'DUE',
    "date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "datePaiement" TIMESTAMP(3),

    CONSTRAINT "commissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reclamations" (
    "id" TEXT NOT NULL,
    "numero" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "interventionId" TEXT,
    "commandeId" TEXT,
    "venteId" TEXT,
    "date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "nature" TEXT NOT NULL,
    "description" TEXT,
    "agentConcerneId" TEXT,
    "solutionProposee" TEXT,
    "decision" TEXT,
    "statut" "StatutReclamation" NOT NULL DEFAULT 'OUVERTE',
    "traiteeParId" TEXT,
    "dateResolution" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "reclamations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "documents" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "entite" TEXT NOT NULL,
    "entiteId" TEXT,
    "format" TEXT NOT NULL,
    "genereParId" TEXT,
    "date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sauvegardes" (
    "id" TEXT NOT NULL,
    "fichier" TEXT NOT NULL,
    "tailleOctets" BIGINT,
    "type" "TypeSauvegarde" NOT NULL,
    "statut" "StatutSauvegarde" NOT NULL,
    "destinations" TEXT[],
    "message" TEXT,
    "dureeMs" INTEGER,
    "declencheParId" TEXT,
    "date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sauvegardes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "agences_code_key" ON "agences"("code");

-- CreateIndex
CREATE UNIQUE INDEX "roles_code_key" ON "roles"("code");

-- CreateIndex
CREATE UNIQUE INDEX "permissions_code_key" ON "permissions"("code");

-- CreateIndex
CREATE UNIQUE INDEX "utilisateurs_identifiant_key" ON "utilisateurs"("identifiant");

-- CreateIndex
CREATE UNIQUE INDEX "utilisateurs_employeId_key" ON "utilisateurs"("employeId");

-- CreateIndex
CREATE INDEX "historique_connexions_date_idx" ON "historique_connexions"("date");

-- CreateIndex
CREATE INDEX "historique_actions_date_idx" ON "historique_actions"("date");

-- CreateIndex
CREATE INDEX "historique_actions_entite_entiteId_idx" ON "historique_actions"("entite", "entiteId");

-- CreateIndex
CREATE UNIQUE INDEX "employes_code_key" ON "employes"("code");

-- CreateIndex
CREATE UNIQUE INDEX "clients_code_key" ON "clients"("code");

-- CreateIndex
CREATE UNIQUE INDEX "clients_telephone_key" ON "clients"("telephone");

-- CreateIndex
CREATE INDEX "clients_nom_idx" ON "clients"("nom");

-- CreateIndex
CREATE UNIQUE INDEX "tricycles_code_key" ON "tricycles"("code");

-- CreateIndex
CREATE UNIQUE INDEX "gps_devices_tricycleId_key" ON "gps_devices"("tricycleId");

-- CreateIndex
CREATE UNIQUE INDEX "gps_devices_identifiantDispositif_key" ON "gps_devices"("identifiantDispositif");

-- CreateIndex
CREATE INDEX "positions_gps_tricycleId_horodatage_idx" ON "positions_gps"("tricycleId", "horodatage");

-- CreateIndex
CREATE UNIQUE INDEX "prestations_code_key" ON "prestations"("code");

-- CreateIndex
CREATE UNIQUE INDEX "tarifs_prestationId_article_key" ON "tarifs"("prestationId", "article");

-- CreateIndex
CREATE UNIQUE INDEX "interventions_mobiles_numero_key" ON "interventions_mobiles"("numero");

-- CreateIndex
CREATE INDEX "interventions_mobiles_statut_idx" ON "interventions_mobiles"("statut");

-- CreateIndex
CREATE INDEX "interventions_mobiles_dateDemande_idx" ON "interventions_mobiles"("dateDemande");

-- CreateIndex
CREATE UNIQUE INDEX "commandes_laverie_numero_key" ON "commandes_laverie"("numero");

-- CreateIndex
CREATE UNIQUE INDEX "commandes_laverie_ticket_key" ON "commandes_laverie"("ticket");

-- CreateIndex
CREATE INDEX "commandes_laverie_statut_idx" ON "commandes_laverie"("statut");

-- CreateIndex
CREATE INDEX "commandes_laverie_dateDepot_idx" ON "commandes_laverie"("dateDepot");

-- CreateIndex
CREATE UNIQUE INDEX "categories_produits_nom_key" ON "categories_produits"("nom");

-- CreateIndex
CREATE UNIQUE INDEX "fournisseurs_code_key" ON "fournisseurs"("code");

-- CreateIndex
CREATE UNIQUE INDEX "produits_reference_key" ON "produits"("reference");

-- CreateIndex
CREATE INDEX "mouvements_stock_produitId_date_idx" ON "mouvements_stock"("produitId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "ventes_numero_key" ON "ventes"("numero");

-- CreateIndex
CREATE INDEX "ventes_date_idx" ON "ventes"("date");

-- CreateIndex
CREATE UNIQUE INDEX "devis_numero_key" ON "devis"("numero");

-- CreateIndex
CREATE UNIQUE INDEX "paiements_numeroRecu_key" ON "paiements"("numeroRecu");

-- CreateIndex
CREATE INDEX "paiements_date_idx" ON "paiements"("date");

-- CreateIndex
CREATE UNIQUE INDEX "caisses_numero_key" ON "caisses"("numero");

-- CreateIndex
CREATE UNIQUE INDEX "depenses_numero_key" ON "depenses"("numero");

-- CreateIndex
CREATE INDEX "depenses_date_idx" ON "depenses"("date");

-- CreateIndex
CREATE UNIQUE INDEX "autres_recettes_numero_key" ON "autres_recettes"("numero");

-- CreateIndex
CREATE UNIQUE INDEX "reclamations_numero_key" ON "reclamations"("numero");

-- CreateIndex
CREATE INDEX "documents_entite_entiteId_idx" ON "documents"("entite", "entiteId");

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permissionId_fkey" FOREIGN KEY ("permissionId") REFERENCES "permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "utilisateurs" ADD CONSTRAINT "utilisateurs_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "utilisateurs" ADD CONSTRAINT "utilisateurs_employeId_fkey" FOREIGN KEY ("employeId") REFERENCES "employes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "historique_connexions" ADD CONSTRAINT "historique_connexions_utilisateurId_fkey" FOREIGN KEY ("utilisateurId") REFERENCES "utilisateurs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "historique_actions" ADD CONSTRAINT "historique_actions_utilisateurId_fkey" FOREIGN KEY ("utilisateurId") REFERENCES "utilisateurs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employes" ADD CONSTRAINT "employes_agenceId_fkey" FOREIGN KEY ("agenceId") REFERENCES "agences"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tricycles" ADD CONSTRAINT "tricycles_agentResponsableId_fkey" FOREIGN KEY ("agentResponsableId") REFERENCES "employes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tricycles" ADD CONSTRAINT "tricycles_agenceId_fkey" FOREIGN KEY ("agenceId") REFERENCES "agences"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gps_devices" ADD CONSTRAINT "gps_devices_tricycleId_fkey" FOREIGN KEY ("tricycleId") REFERENCES "tricycles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "positions_gps" ADD CONSTRAINT "positions_gps_tricycleId_fkey" FOREIGN KEY ("tricycleId") REFERENCES "tricycles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "positions_gps" ADD CONSTRAINT "positions_gps_gpsDeviceId_fkey" FOREIGN KEY ("gpsDeviceId") REFERENCES "gps_devices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "positions_gps" ADD CONSTRAINT "positions_gps_interventionId_fkey" FOREIGN KEY ("interventionId") REFERENCES "interventions_mobiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tarifs" ADD CONSTRAINT "tarifs_prestationId_fkey" FOREIGN KEY ("prestationId") REFERENCES "prestations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interventions_mobiles" ADD CONSTRAINT "interventions_mobiles_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interventions_mobiles" ADD CONSTRAINT "interventions_mobiles_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "employes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interventions_mobiles" ADD CONSTRAINT "interventions_mobiles_tricycleId_fkey" FOREIGN KEY ("tricycleId") REFERENCES "tricycles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interventions_mobiles" ADD CONSTRAINT "interventions_mobiles_agenceId_fkey" FOREIGN KEY ("agenceId") REFERENCES "agences"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "details_interventions" ADD CONSTRAINT "details_interventions_interventionId_fkey" FOREIGN KEY ("interventionId") REFERENCES "interventions_mobiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "details_interventions" ADD CONSTRAINT "details_interventions_tarifId_fkey" FOREIGN KEY ("tarifId") REFERENCES "tarifs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "statuts_interventions" ADD CONSTRAINT "statuts_interventions_interventionId_fkey" FOREIGN KEY ("interventionId") REFERENCES "interventions_mobiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commandes_laverie" ADD CONSTRAINT "commandes_laverie_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commandes_laverie" ADD CONSTRAINT "commandes_laverie_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "employes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commandes_laverie" ADD CONSTRAINT "commandes_laverie_agenceId_fkey" FOREIGN KEY ("agenceId") REFERENCES "agences"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "details_commandes" ADD CONSTRAINT "details_commandes_commandeId_fkey" FOREIGN KEY ("commandeId") REFERENCES "commandes_laverie"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "details_commandes" ADD CONSTRAINT "details_commandes_prestationId_fkey" FOREIGN KEY ("prestationId") REFERENCES "prestations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "details_commandes" ADD CONSTRAINT "details_commandes_tarifId_fkey" FOREIGN KEY ("tarifId") REFERENCES "tarifs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "etapes_traitement" ADD CONSTRAINT "etapes_traitement_commandeId_fkey" FOREIGN KEY ("commandeId") REFERENCES "commandes_laverie"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "etapes_traitement" ADD CONSTRAINT "etapes_traitement_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "employes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "produits" ADD CONSTRAINT "produits_categorieId_fkey" FOREIGN KEY ("categorieId") REFERENCES "categories_produits"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "produits" ADD CONSTRAINT "produits_fournisseurId_fkey" FOREIGN KEY ("fournisseurId") REFERENCES "fournisseurs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mouvements_stock" ADD CONSTRAINT "mouvements_stock_produitId_fkey" FOREIGN KEY ("produitId") REFERENCES "produits"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mouvements_stock" ADD CONSTRAINT "mouvements_stock_venteId_fkey" FOREIGN KEY ("venteId") REFERENCES "ventes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mouvements_stock" ADD CONSTRAINT "mouvements_stock_fournisseurId_fkey" FOREIGN KEY ("fournisseurId") REFERENCES "fournisseurs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ventes" ADD CONSTRAINT "ventes_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "clients"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ventes" ADD CONSTRAINT "ventes_agenceId_fkey" FOREIGN KEY ("agenceId") REFERENCES "agences"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "details_ventes" ADD CONSTRAINT "details_ventes_venteId_fkey" FOREIGN KEY ("venteId") REFERENCES "ventes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "details_ventes" ADD CONSTRAINT "details_ventes_produitId_fkey" FOREIGN KEY ("produitId") REFERENCES "produits"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "devis" ADD CONSTRAINT "devis_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paiements" ADD CONSTRAINT "paiements_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "clients"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paiements" ADD CONSTRAINT "paiements_interventionId_fkey" FOREIGN KEY ("interventionId") REFERENCES "interventions_mobiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paiements" ADD CONSTRAINT "paiements_commandeId_fkey" FOREIGN KEY ("commandeId") REFERENCES "commandes_laverie"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paiements" ADD CONSTRAINT "paiements_venteId_fkey" FOREIGN KEY ("venteId") REFERENCES "ventes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paiements" ADD CONSTRAINT "paiements_caisseId_fkey" FOREIGN KEY ("caisseId") REFERENCES "caisses"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "caisses" ADD CONSTRAINT "caisses_agenceId_fkey" FOREIGN KEY ("agenceId") REFERENCES "agences"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mouvements_caisse" ADD CONSTRAINT "mouvements_caisse_caisseId_fkey" FOREIGN KEY ("caisseId") REFERENCES "caisses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mouvements_caisse" ADD CONSTRAINT "mouvements_caisse_paiementId_fkey" FOREIGN KEY ("paiementId") REFERENCES "paiements"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mouvements_caisse" ADD CONSTRAINT "mouvements_caisse_depenseId_fkey" FOREIGN KEY ("depenseId") REFERENCES "depenses"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "depenses" ADD CONSTRAINT "depenses_caisseId_fkey" FOREIGN KEY ("caisseId") REFERENCES "caisses"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commissions" ADD CONSTRAINT "commissions_employeId_fkey" FOREIGN KEY ("employeId") REFERENCES "employes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commissions" ADD CONSTRAINT "commissions_interventionId_fkey" FOREIGN KEY ("interventionId") REFERENCES "interventions_mobiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commissions" ADD CONSTRAINT "commissions_commandeId_fkey" FOREIGN KEY ("commandeId") REFERENCES "commandes_laverie"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reclamations" ADD CONSTRAINT "reclamations_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reclamations" ADD CONSTRAINT "reclamations_interventionId_fkey" FOREIGN KEY ("interventionId") REFERENCES "interventions_mobiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reclamations" ADD CONSTRAINT "reclamations_commandeId_fkey" FOREIGN KEY ("commandeId") REFERENCES "commandes_laverie"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reclamations" ADD CONSTRAINT "reclamations_venteId_fkey" FOREIGN KEY ("venteId") REFERENCES "ventes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reclamations" ADD CONSTRAINT "reclamations_agentConcerneId_fkey" FOREIGN KEY ("agentConcerneId") REFERENCES "employes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

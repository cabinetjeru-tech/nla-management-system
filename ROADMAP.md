# ROADMAP – État d'avancement

Légende : ✅ réalisé et testé • 🟡 réalisé, à valider sur le terrain • ⏳ à faire

## Phase 1 – Socle Windows ✅
- ✅ Base PostgreSQL locale, schéma de 35 tables, migrations
- ✅ Serveur local Fastify écoutant sur le réseau (HTTP 3000 + HTTPS 3443)
- ✅ Authentification individuelle, mots de passe robustes, changement obligatoire à la 1re connexion, blocage après 5 échecs
- ✅ 7 rôles prédéfinis + rôles personnalisés, 44 permissions contrôlées côté serveur
- ✅ Tableau de bord (CA jour/mois, recettes par activité, dépenses, résultat, compteurs, 6 graphiques, filtres de période)
- ✅ Mode tout-en-un : PostgreSQL embarqué, création automatique de la base, arrêt propre, reprise après plantage (testé)
- ✅ Application de bureau avec menu natif : sauvegardes, accès téléphones activable, adresse, journal, démarrage avec Windows (testé sous Linux)
- 🟡 Installateur Windows (compilé depuis Linux ; premier essai à faire sur le PC du siège)

## Phase 2 – Mobile, clients, tarifs ✅
- ✅ Clients (fiche unique, anti-doublon par téléphone, recherche, historique, dettes)
- ✅ Catalogue prestations/tarifs configurable (50 FCFA/vêtement ; textiles lourds au prix négocié ; tarifs du siège non inventés)
- ✅ Interventions mobiles : demande, affectation agent/tricycle, 11 statuts, compte rendu agent, paiement, clôture, annulation, tickets
- ✅ Personnel et agents (fiches, performance, recettes générées, commissions facultatives)

## Phase 3 – Siège ✅
- ✅ Commandes avec ticket, acompte, reste à payer, date de retrait
- ✅ Étapes : tri, lavage, séchage, repassage, pliage, contrôle qualité, préparation, remise
- ✅ Bon de dépôt, fiche de travail imprimable, facture ; recherche par ticket

## Phase 4 – Commerce ✅
- ✅ Produits, catégories, fournisseurs, stock vente ≠ stock consommation interne
- ✅ Entrées, sorties, consommations, inventaires, ajustements, alertes, historique
- ✅ Ventes (caisse tactile), remises, crédit, annulation avec restitution du stock, devis, factures

## Phase 5 – Finances ✅
- ✅ Caisse : ouverture, mouvements, clôture avec solde théorique / réel / écart, état de caisse PDF
- ✅ Dépenses par catégorie et par activité, recettes diverses
- ✅ Rapports : CA, encaissements, trésorerie, résultat estimé, rentabilité mobile / siège / commerce ; PDF et Excel
- ⏳ Plan comptable SYSCOHADA, journaux et grand livre (à concevoir **avec un comptable agréé**)

## Phase 6 – GPS ✅ (sans connexion automatique)
- ✅ Tricycles, fiche d'identification du dispositif GPS
- ✅ Positions manuelles et par le téléphone de l'agent (HTTPS local), date de dernière localisation toujours affichée
- ✅ Carte (tricycles, interventions, zones, historique des déplacements)
- ⏳ Connecteur LAVATOR : **préalable** = obtenir de LAVATOR le modèle du GPS, son fournisseur, son protocole et l'accès API/flux. Le point d'entrée `/api/gps/ingestion` est prêt.

## Phase 7 – Android et Web ⏳
- ✅ Sauvegardes sans outil externe (.nlabak), import depuis une clé USB, restauration testée
- ✅ Accès Android par navigateur sur le Wi-Fi (interface adaptée au téléphone, installable sur l'écran d'accueil)
- ⏳ Application Android Capacitor (même interface `web/dist`, même API) – permet la géolocalisation native sans certificat
- ⏳ Accès distant sécurisé (VPS ou tunnel), HTTPS avec certificat reconnu, sauvegardes hors site
- ⏳ Multi-agences (table `agences` déjà en place) et synchronisation

## Améliorations envisagées
- Notifications SMS / WhatsApp au client (« linge prêt ») – nécessite un fournisseur payant, à décider
- Impression thermique 80 mm des tickets
- Mode hors ligne pour l'agent mobile (saisie sans réseau puis synchronisation)
- Paie (bulletins) à partir des fiches employés

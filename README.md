# NLA MANAGEMENT SYSTEM

**NOUVELLE LAVERIE AFRICAINE** — *L'innovation africaine au service de la propreté.*

Logiciel de gestion de la laverie mobile (tricycle solaire LAVATOR), de la laverie et du pressing au siège, et du commerce de produits et matériels de blanchisserie.

- Il fonctionne **entièrement en local** : l'ordinateur Windows du siège héberge la base PostgreSQL, le serveur et les sauvegardes. Aucun abonnement cloud n'est nécessaire.
- Les employés y accèdent depuis leur **téléphone Android**, par le Wi-Fi de l'entreprise.
- L'interface est en français, les montants en FCFA, et chaque profil a ses propres autorisations, contrôlées par le serveur.

| Document | Contenu |
|---|---|
| [ARCHITECTURE.md](ARCHITECTURE.md) | Choix techniques, organisation du code, évolution Android/Web |
| [DATABASE.md](DATABASE.md) | Les 35 tables, relations et règles d'intégrité |
| [INSTALLATION.md](INSTALLATION.md) | Installation sur le PC du siège, accès téléphones, sauvegardes |
| [ROADMAP.md](ROADMAP.md) | Ce qui est fait, testé, et ce qui reste |
| [docs/GUIDE_UTILISATEUR.md](docs/GUIDE_UTILISATEUR.md) | Mode d'emploi par activité et par rôle |

## Modules
Tableau de bord • Interventions mobiles • Laverie & pressing • Clients • Réclamations • Tricycles & GPS • Carte • Ventes • Produits & stocks • Fournisseurs • Devis • Caisse • Dépenses & recettes • Rapports financiers (PDF/Excel) • Personnel & agents • Prestations & tarifs • Utilisateurs & rôles • Sauvegardes • Journal d'activité • Paramètres

## Livrables Windows
- `NLA Management System_1.0.0_x64-setup.exe` : application de bureau et serveur local en un seul installateur.
- `NLA-Serveur.zip` : paquet serveur autonome (Node.js portable inclus), installé avec `INSTALLER.cmd`.

Ces fichiers se construisent avec `scripts/construire-paquet-windows.sh` et `desktop/` (voir INSTALLATION.md § F).

## Tests
`cd server && npm test` : tests d'intégration sur une vraie base PostgreSQL. Ils couvrent l'authentification, les permissions, les calculs, les parcours complets mobile, siège et commerce, la caisse, les rapports, les PDF, Excel et les sauvegardes.

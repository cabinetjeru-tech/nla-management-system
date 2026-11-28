# ARCHITECTURE – NLA MANAGEMENT SYSTEM

Logiciel de gestion de **NOUVELLE LAVERIE AFRICAINE** : laverie mobile (tricycle solaire LAVATOR), laverie et pressing au siège, commerce de produits et matériels.

## 1. Contraintes qui ont guidé les choix

| Contrainte | Réponse |
|---|---|
| Pas de budget serveur distant | Tout tourne sur **l'ordinateur Windows du siège** : base, serveur, fichiers, sauvegardes |
| Employés sur téléphones Android | L'ordinateur sert l'application sur le **Wi-Fi local** (`http://IP-du-PC:3000`) |
| Pas de dépendance à Internet | Aucune API cloud. Internet n'est utile que pour le fond de carte OpenStreetMap |
| Évolution vers Android et Web | **Une seule** interface React et **une seule** API REST, réutilisées par toutes les phases |
| Coûts maîtrisés | Uniquement des logiciels libres et gratuits (PostgreSQL, Node.js, React, Tauri) |

## 2. Vue d'ensemble (mode tout-en-un, gratuit)

```
          Ordinateur Windows du siège
 ┌──────────────────────────────────────────────────────────────────────┐
 │  NLA Management System.exe (Tauri) — fenêtre + menu natif            │
 │   │ à l'ouverture : lance le serveur ; à la fermeture : l'arrête     │
 │   ▼                                                                  │
 │  Node.js portable → dist/src/lanceur.js                              │
 │   ├── PostgreSQL 17 embarqué (pg_ctl) : C:\NLA\data\pgdata          │
 │   │      port 5433, écoute UNIQUEMENT localhost                      │
 │   ├── migrations + initialisation (rôles, admin, catalogue)          │
 │   └── Serveur NLA (Fastify)                                          │
 │        ├── API REST /api/* (JWT, permissions, métier)                │
 │        ├── Interface React compilée (PC et téléphones)               │
 │        ├── HTTP :3000 + HTTPS :3443 (certificat local, pour le GPS)  │
 │        ├── PDF / Excel                                               │
 │        └── Sauvegardes .nlabak → C:\NLA\data\sauvegardes (+ clé USB) │
 └──────────────────────────────────────────────────────────────────────┘
          ▲ Wi-Fi local (si « Accès depuis les téléphones » est coché)
   Téléphones Android (Chrome → http://192.168.x.x:3000)
```

- **Cycle de vie** : l'application lance `node lanceur.js` sans fenêtre console. À la fermeture (ou Fichier › Quitter), elle demande un arrêt propre (`POST /api/systeme/arret`, jeton secret, depuis l'ordinateur uniquement). Le serveur ferme ses connexions puis arrête PostgreSQL (`pg_ctl stop -m fast`). En dernier recours, l'application arrête PostgreSQL elle-même.
- **Robustesse** : après un plantage, PostgreSQL et le serveur restés actifs sont réutilisés au lancement suivant, puis arrêtés normalement. Une seule fenêtre NLA peut être ouverte à la fois.
- **Accès téléphones** : coché, le serveur écoute sur `0.0.0.0` ; décoché, sur `127.0.0.1` (redémarrage automatique). La base de données n'est jamais exposée au réseau.
- **Mode avancé** : le même serveur fonctionne aussi avec un PostgreSQL classique (`node dist/src/main.js` + `DATABASE_URL`). C'est ce mode qui servira pour un hébergement en ligne.

## 3. Technologies

| Couche | Choix | Pourquoi |
|---|---|---|
| Interface | React 19 + TypeScript + Vite + Tailwind CSS 4 | Une seule interface « responsive » pour PC et téléphone |
| Graphiques / carte | Recharts, Leaflet (OpenStreetMap) | Gratuits, fonctionnent hors ligne (la carte affiche les points même sans fond) |
| Application Windows | Tauri 2 (installateur NSIS) | Exécutable léger (WebView2), pas d'Electron |
| API | Node.js 22 + **Fastify 5** | Rapide, simple, modulaire ; validation **zod** |
| Base de données | **PostgreSQL 17 embarqué** (binaires `@embedded-postgres/windows-x64`) + **Prisma 7** | Aucune installation séparée ; Prisma 7 n'a plus de moteur natif → paquet sans compilation |
| Sauvegardes | Export JSON compressé (`json_agg`) / restauration transactionnelle (`json_populate_recordset`) | Aucun outil externe (pas de `pg_dump`), fichier portable `.nlabak` |
| Authentification | JWT (12 h) + bcrypt, permissions chargées depuis la base à chaque requête | Révocation immédiate (désactivation, changement de rôle) |
| Documents | pdfkit (PDF), exceljs (XLSX) | Générés côté serveur, identiques sur PC et téléphone |

Aucune dépendance native : le dossier `node_modules` préparé sous Linux fonctionne tel quel sous Windows. Les migrations sont appliquées par `src/outils/migrer.ts` (compatible avec la table `_prisma_migrations`), ce qui évite d'avoir besoin du moteur binaire de Prisma sur le PC du siège.

## 4. Organisation du code

```
nla-management-system/
├── server/                    API + logique métier
│   ├── prisma/schema.prisma   modèle de données (35 tables)
│   ├── prisma/migrations/     migrations SQL versionnées
│   ├── prisma/seed.ts         rôles, permissions, admin, catalogue (sans tarifs inventés)
│   ├── prisma/demo-seed.ts    données FICTIVES « DÉMO » (formation uniquement)
│   ├── src/app.ts             assemblage Fastify (sécurité, erreurs, routes, fichiers web)
│   ├── src/main.ts            démarrage HTTP/HTTPS, affichage des adresses réseau
│   ├── src/plugins/auth.ts    JWT, session, requirePerm()
│   ├── src/lib/               permissions, numérotation, audit, paramètres, utilitaires
│   ├── src/services/          paiements, stock, statistiques, PDF, Excel, sauvegarde
│   ├── src/modules/           une route par domaine (clients, interventions, commandes…)
│   ├── src/outils/migrer.ts   migrateur autonome (sans moteur Prisma)
│   ├── src/lanceur.ts         mode tout-en-un : PostgreSQL embarqué + serveur
│   └── test/                  tests d'intégration sur une vraie base PostgreSQL
├── web/                       interface React (pages, composants, hooks)
├── desktop/                   application Tauri : menu natif, lancement/arrêt du serveur, installateur NSIS
├── scripts/windows/           lancement du serveur seul (dépannage)
└── scripts/construire-paquet-windows.sh   construit release/NLA-Serveur.zip
```

## 5. Principes métier implémentés côté serveur

- **Toutes les autorisations sont vérifiées par l'API** (`requirePerm`), l'interface ne fait que masquer les menus. Un agent mobile ne voit que les interventions dont il est l'agent (filtrage en base), jamais les dépenses, la caisse, les rapports ni les salaires.
- **Les prix font foi côté serveur** : un prix catalogue l'emporte sur le prix envoyé ; un article sans tarif exige un prix saisi (pas de tarif inventé). Le lavage mobile ordinaire est calculé `nombre × prix configuré (50 FCFA)` ; les textiles lourds sont toujours saisis au prix négocié.
- **L'eau n'est jamais facturée ni comptée en dépense** pour le mobile. Les frais de déplacement sont désactivés par défaut et paramétrables.
- **Paiements** centralisés (`services/paiements.ts`) : numéro de reçu, rattachement à la caisse ouverte, mouvement de caisse, refus des trop-perçus, annulation par contre-passation.
- **Stock** atomique (`services/stock.ts`) : refus de stock négatif, historique avec stock avant/après, stock de consommation interne distinct du stock destiné à la vente.
- **Numérotation** sans doublon par compteur PostgreSQL (`INT-2026-00001`, `CMD-…`, `VTE-…`, `REC-…`, `DEP-…`), tickets courts lisibles (`K7P2QX`).
- **Traçabilité** : journal des connexions (avec blocage après 5 échecs en 15 min) et des opérations sensibles ; suppression logique des clients ; annulations motivées au lieu de suppressions.
- **Indicateurs financiers distincts** : chiffre d'affaires ≠ encaissements ≠ trésorerie ≠ résultat estimé (définitions dans `services/stats.ts` et dans l'écran Rapports).

## 6. GPS

Aucun protocole GPS LAVATOR n'est supposé. L'architecture prévoit :
1. `gps_devices` : fiche d'identification (IMEI, fournisseur, modèle, protocole, API disponible) à compléter avec LAVATOR ;
2. `positions_gps` avec **source** (`MANUELLE`, `TELEPHONE_AGENT`, `DISPOSITIF_GPS`) et **horodatage réel** ;
3. `POST /api/gps/ingestion` : point d'entrée pour un futur connecteur, refusé tant que `integrationActive` est faux.

Les navigateurs n'autorisent la géolocalisation qu'en contexte sécurisé : le serveur ouvre donc aussi **HTTPS sur le port 3443** avec un certificat auto-signé généré localement.

## 7. Évolution prévue (sans réécriture)

| Phase | Ce qui change | Ce qui ne change pas |
|---|---|---|
| 3 – Application Android | Projet Capacitor qui embarque `web/dist` et pointe vers l'adresse du serveur (CORS déjà ouvert, jetons Bearer) | API, base, interface |
| 4 – Web à distance | Hébergement du même serveur sur un VPS ou accès via tunnel/VPN, HTTPS avec certificat réel | Code identique ; variables `.env` |
| 5 – Plusieurs agences | Table `agences` déjà présente et liée aux employés, tricycles, interventions, commandes, ventes, caisses | Modèle de données |

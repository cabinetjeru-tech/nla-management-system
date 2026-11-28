# DATABASE – Modèle de données

Base **PostgreSQL 16** `nla_db`, gérée par Prisma (`server/prisma/schema.prisma`). Toutes les tables ont des identifiants **UUID** (pas de collision lors d'une future synchronisation multi-agences). Montants : **entiers en FCFA**. Quantités de stock : décimales (arrondies à 3 chiffres).

## Tables (nom en base → rôle)

### Organisation et sécurité
| Table | Rôle | Clés / contraintes |
|---|---|---|
| `agences` | Siège et futures agences | `code` unique |
| `parametres` | Paramètres (entreprise, tarif mobile, frais de déplacement, sauvegarde) en JSON | `cle` PK |
| `compteurs` | Numérotation atomique par préfixe et année | PK (`cle`, `annee`) |
| `roles` | Profils (7 prédéfinis + personnalisés) | `code` unique |
| `permissions` | 44 autorisations élémentaires | `code` unique |
| `role_permissions` | Liaison rôle ↔ permission | PK composite, cascade |
| `utilisateurs` | Comptes (identifiant, hash bcrypt, rôle, employé lié, `versionJeton`) | `identifiant` unique, `employeId` unique |
| `historique_connexions` | Toutes les tentatives (succès/échec, IP, appareil) | index date |
| `historique_actions` | Journal des opérations sensibles | index date, (entité, id) |
| `sauvegardes` | Historique des sauvegardes (fichier, taille, destinations, statut) | — |
| `documents` | Journal des PDF/Excel générés | index (entité, id) |

### Personnel, clients, tricycles
| Table | Rôle | Clés / contraintes |
|---|---|---|
| `employes` | Fiches du personnel ; champs agent mobile (zone, planning, taux de commission) | `code` unique, suppression logique |
| `clients` | Fiche unique pour les 3 activités | `code` unique, **`telephone` unique** (anti-doublon), suppression logique |
| `tricycles` | Parc LAVATOR, état, agent responsable | `code` unique |
| `gps_devices` | Identification du dispositif GPS (IMEI, protocole, API…) | `identifiantDispositif` unique, 1 par tricycle |
| `positions_gps` | Positions avec **source** et **horodatage réel** | index (tricycle, horodatage) |

### Prestations
| Table | Rôle |
|---|---|
| `prestations` | Catalogue (mobile / siège), catégorie de recette, mode « par article » ou « sur devis », étapes incluses |
| `tarifs` | Prix par article ; `prixUnitaire` NULL + `surDevis` = prix négocié. Unique (prestation, article) |

### Laverie mobile
| Table | Rôle |
|---|---|
| `interventions_mobiles` | Demande → réalisation : client, lieu, GPS, agent, tricycle, statut, quantités réelles, montants (ordinaire, particulier, frais, réduction, total, payé), heures, linge remis |
| `details_interventions` | Lignes : vêtements ordinaires (prix figé à la création) et textiles particuliers (prix négocié) |
| `statuts_interventions` | Chronologie des statuts (qui, quand, commentaire) |

### Laverie fixe & pressing
| Table | Rôle |
|---|---|
| `commandes_laverie` | Numéro, **ticket** unique, client, dépôt, retrait prévu, statut, montants, remise au client |
| `details_commandes` | Articles, prestation, quantité, prix unitaire, montant |
| `etapes_traitement` | Fiche de suivi : réception, tri, lavage, séchage, repassage, pliage, contrôle qualité, préparation, remise |

### Commerce et stocks
| Table | Rôle |
|---|---|
| `categories_produits`, `fournisseurs` | Référentiels |
| `produits` | `typeStock` = CONSOMMATION_INTERNE ou VENTE ; `nature` = PRODUIT ou MATERIEL ; prix d'achat/vente ; stock ; seuil d'alerte |
| `mouvements_stock` | Entrées, sorties, ventes, consommations, inventaires, ajustements, annulations (stock avant/après) |
| `ventes`, `details_ventes` | Ventes avec prix d'achat figé (calcul de la marge) |
| `devis` | Devis (lignes JSON), statut |

### Finances
| Table | Rôle |
|---|---|
| `paiements` | Encaissements : reçu unique, opération liée (intervention / commande / vente), activité, catégorie de recette, mode, caisse, annulation |
| `caisses` | Sessions : ouverture, clôture, solde théorique, solde réel, écart |
| `mouvements_caisse` | Encaissements / décaissements de la session |
| `depenses` | Dépenses par catégorie et par activité (MOBILE, SIEGE, COMMERCE, GENERAL) |
| `autres_recettes` | Recettes diverses |
| `commissions` | Commissions des agents (si un taux est défini) |

### Qualité
| Table | Rôle |
|---|---|
| `reclamations` | Client, opération concernée, nature, agent concerné, solution, décision, statut |

## Relations principales

```
clients 1─n interventions_mobiles n─1 employes (agent) ; n─1 tricycles
clients 1─n commandes_laverie 1─n details_commandes n─1 prestations / tarifs
                                1─n etapes_traitement
clients 1─n ventes 1─n details_ventes n─1 produits 1─n mouvements_stock
paiements n─1 (intervention | commande | vente) ; n─1 caisses
caisses 1─n mouvements_caisse ; depenses n─1 caisses (si payées en caisse)
tricycles 1─1 gps_devices ; tricycles 1─n positions_gps
utilisateurs n─1 roles n─n permissions ; utilisateurs 1─1 employes
```

## Règles d'intégrité

- Doublons évités par contraintes `UNIQUE` (téléphone client, identifiant, codes, numéros, tickets, références produits).
- Clés étrangères sans suppression en cascade sur les données métier : rien ne disparaît accidentellement ; on **annule** (avec motif) ou on **archive**.
- Stock jamais négatif (contrôle transactionnel).
- Paiement jamais supérieur au reste dû.

## Migrations

- Développement : `npx prisma migrate dev --name <nom>` (dans `server/`).
- Production Windows : `node dist/src/outils/migrer.js prisma/migrations` (appliqué automatiquement par l'installateur et à chaque mise à jour).

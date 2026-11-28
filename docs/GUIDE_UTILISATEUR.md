# Guide d'utilisation – NLA MANAGEMENT SYSTEM

Le logiciel est entièrement en français et les montants sont en FCFA. Chaque employé se connecte avec son **propre identifiant**, et ne voit que les menus autorisés par son rôle.

## 0. Ouvrir et fermer le logiciel
- Ouvrez **NLA Management System** depuis le bureau. La base de données démarre toute seule (quelques secondes).
- Les téléphones ne peuvent se connecter que **tant que le logiciel est ouvert** sur l'ordinateur du siège. Cochez **Fichier › Lancer au démarrage de Windows**.
- **Fichier › Accès depuis les téléphones (Wi-Fi)** autorise ou bloque les téléphones ; **Fichier › Adresse pour les téléphones…** affiche l'adresse à leur donner.
- Fermez avec **Fichier › Quitter** (ou la croix) : les données sont enregistrées et la base est arrêtée proprement.

## 1. Rôles prédéfinis
| Rôle | Peut… |
|---|---|
| Promoteur / Administrateur | tout faire, créer les comptes, personnaliser les rôles, consulter le journal, sauvegarder et restaurer |
| Responsable d'exploitation | gérer les interventions, les commandes, les clients, le personnel, les tricycles et les réclamations (sans les chiffres financiers globaux ni les salaires) |
| Agent mobile | voir **uniquement ses** interventions, avancer les statuts, saisir le compte rendu, encaisser, envoyer sa position |
| Agent de laverie | réceptionner les commandes du siège, avancer les étapes, encaisser, imprimer les bons |
| Caissier | encaisser, gérer la caisse (ouverture, clôture), enregistrer les dépenses, imprimer les reçus |
| Gestionnaire commercial | produits, stocks, fournisseurs, ventes, devis |
| Comptable | consulter les recettes, les dépenses, la caisse, les rapports et la rentabilité (lecture seule) |

Le menu **Utilisateurs & rôles › Rôles** permet de créer un rôle sur mesure en cochant les autorisations.

## 2. Laverie mobile – déroulement d'une intervention
1. **Appel du client** → *Interventions mobiles › Nouvelle demande* : rechercher le client par téléphone (ou le créer), puis renseigner le quartier, l'adresse, le point de repère, l'heure souhaitée et le nombre estimé de vêtements.
2. **Affectation** : choisir l'agent et le tricycle (à la création ou plus tard). Le statut passe à « Agent affecté ».
3. **Sur le téléphone de l'agent** (*Mes interventions*) : appeler le client d'un clic, ouvrir l'itinéraire, puis toucher successivement « Je pars chez le client », « Je suis arrivé » et « Je commence le lavage ».
4. **Compte rendu** : saisir le nombre réel de vêtements ordinaires (× 50 FCFA), ajouter les couettes, draps, rideaux, tapis… avec le **prix négocié**, les heures, les observations, et confirmer la remise du linge. Le paiement peut être saisi au même moment (espèces, Orange Money, Moov Money…).
5. **Clôture** par le responsable : elle est possible lorsque le linge est remis et que tout est payé. Sinon, il faut choisir « Clôturer avec solde dû », et la dette reste inscrite sur la fiche du client.

L'eau est fournie par le client : elle n'est jamais facturée. Les frais de déplacement sont désactivés par défaut (*Paramètres › Laverie mobile*).

## 3. Laverie & pressing au siège
1. *Laverie & pressing › Nouvelle commande* : choisir le client, puis ajouter les articles avec leur traitement (lavage seul, repassage seul, complet…). Si aucun tarif n'existe, saisir le prix convenu. Indiquer ensuite l'acompte éventuel.
2. Le **bon de dépôt** s'imprime avec le **ticket** (ex. `K7P2QX`) à remettre au client.
3. Imprimer la **fiche de travail** pour l'atelier.
4. Faire avancer les étapes en touchant les pastilles : Tri, Lavage, Séchage, Repassage, Pliage, Contrôle qualité, Préparation. Le statut passe à « Prêt à récupérer ».
5. Au retrait, rechercher le **ticket**, encaisser le reste, puis valider « Remise au client ». La remise est refusée tant qu'il reste un montant dû, sauf dérogation du responsable.

## 4. Commerce
- *Produits & stocks* : chaque produit est soit **destiné à la vente**, soit en **consommation interne** (lessive utilisée par l'atelier). Les mouvements possibles sont les entrées (réception d'un fournisseur), les sorties, les consommations, les inventaires et les ajustements, chacun avec un motif. Une alerte apparaît dès que le stock atteint le seuil.
- *Ventes › Nouvelle vente* : toucher les produits, régler les quantités, appliquer une remise, puis encaisser. La facture s'imprime. L'annulation d'une vente remet les produits en stock.
- *Devis* : pour les textiles lourds, les prestations spéciales ou le matériel.

## 5. Caisse et finances
- **Ouvrir la caisse** le matin avec le fond de caisse. Tous les paiements enregistrés ensuite y sont rattachés.
- Une dépense payée avec l'argent de la caisse s'enregistre dans *Dépenses* en cochant « Payée avec l'argent de la caisse ».
- **Clôturer** le soir : compter les espèces et saisir le montant. Le logiciel calcule l'écart (une explication est obligatoire en cas d'écart) et imprime l'état de caisse.
- *Rapports financiers* :
  - **Chiffre d'affaires** : ce qui a été vendu ou réalisé, payé ou non.
  - **Encaissements** : l'argent réellement reçu.
  - **Trésorerie** : les encaissements moins les dépenses.
  - **Résultat estimé** : le chiffre d'affaires, moins le coût d'achat des marchandises vendues, moins les dépenses.
  - Les rapports présentent aussi la rentabilité du mobile, du siège et du commerce, et s'exportent en PDF et en Excel.

## 6. Tricycles et GPS
- *Tricycles* : état, agent responsable, dispositif GPS (à identifier avec LAVATOR).
- Positions : « Ma position » (téléphone de l'agent, via l'adresse **https**) ou « Saisie manuelle ».
- *Carte* : la dernière position connue de chaque tricycle s'affiche **toujours avec sa date et sa source**. Le logiciel n'invente aucune position.

## 7. Réclamations
Enregistrer la réclamation du client avec l'opération concernée et l'agent en cause. Le responsable saisit ensuite la solution, la décision et le statut. L'historique sert au suivi de la qualité.

## 8. Bonnes pratiques
- Faire changer le mot de passe de chaque employé à sa première connexion (c'est automatique). Désactiver le compte d'un employé qui quitte l'entreprise.
- Indiquer une clé USB ou un disque dans *Paramètres › Sauvegarde automatique* et le brancher régulièrement. Télécharger une sauvegarde chaque semaine et la garder hors du bureau.
- Ne jamais utiliser les données « DÉMO » sur la base réelle.

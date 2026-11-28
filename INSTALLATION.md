# INSTALLATION – NLA MANAGEMENT SYSTEM

Le logiciel est **gratuit et tout-en-un** : l'installateur contient l'application, le serveur local, la base de données PostgreSQL et Node.js. Il n'y a rien d'autre à installer, aucun abonnement, et aucun serveur à louer.

## 1. Installer (ordinateur du siège)

Configuration conseillée : Windows 10 ou 11 64 bits, 4 Go de RAM au minimum (8 Go conseillés), 2 Go d'espace libre.

1. Double-cliquer sur **`NLA Management System_1.0.0_x64-setup.exe`**, puis accepter la demande d'autorisation de Windows.
   - Si Windows affiche « Windows a protégé votre ordinateur », cliquer sur **Informations complémentaires**, puis **Exécuter quand même**. Ce message s'affiche parce que le logiciel n'a pas de signature commerciale payante.
2. Cliquer sur Suivant, puis Installer. L'installateur prépare le dossier des données `C:\NLA\data` et autorise le logiciel dans le pare-feu Windows (réseau privé).
3. Ouvrir **NLA Management System** (icône sur le bureau ou menu Démarrer).
   - Au premier lancement, la base de données est créée automatiquement (quelques secondes).
4. Se connecter avec l'identifiant **`admin`** et le mot de passe **`Admin2026`**. Le logiciel demande aussitôt de choisir un mot de passe personnel.

Si l'ordinateur n'a jamais utilisé Microsoft Edge WebView2 (rare sous Windows 10/11 à jour), l'installateur le télécharge ; une connexion Internet est alors nécessaire, une seule fois.

## 2. Premiers réglages (15 minutes)

1. **Paramètres** : vérifier le nom de l'entreprise, le téléphone officiel (+226 73 12 26 12), l'adresse, l'IFU et le RCCM.
2. **Prestations & tarifs** : saisir les tarifs du siège (aucun n'est prédéfini). Le lavage mobile est réglé à 50 FCFA par vêtement.
3. **Personnel & agents** : créer les employés.
4. **Utilisateurs & rôles** : créer un compte par employé. Pour un agent mobile, il faut lier sa fiche employé.
5. **Tricycles** : enregistrer les tricycles et leur agent.
6. **Fichier › Lancer au démarrage de Windows** : cocher cette option, pour que les téléphones puissent se connecter dès que l'ordinateur est allumé.

## 3. Menu de l'application

| Menu | Rôle |
|---|---|
| Fichier › Ouvrir le dossier des sauvegardes | Ouvre `C:\NLA\data\sauvegardes` dans l'Explorateur |
| Fichier › Sauvegarder maintenant… | Ouvre la page Sauvegardes (sauvegarde, import, restauration) |
| Fichier › ✓ Accès depuis les téléphones (Wi-Fi) | Coché : les téléphones du Wi-Fi peuvent se connecter. Décoché : seul cet ordinateur a accès |
| Fichier › Adresse pour les téléphones… | Affiche l'adresse à saisir sur les téléphones |
| Fichier › Lancer au démarrage de Windows | Ouvre NLA automatiquement à l'allumage de l'ordinateur |
| Fichier › Journal technique | Ouvre le journal du serveur (en cas de problème) |
| Fichier › Quitter (Ctrl+Q) | Ferme le logiciel et arrête proprement la base de données |
| Affichage | Tableau de bord, Recharger (F5), Plein écran (F11), Agrandir / Réduire / Taille normale |
| Aide | Guide d'utilisation (F1), À propos |

**Important :** les téléphones fonctionnent tant que le logiciel est **ouvert** sur l'ordinateur du siège. Si vous fermez la fenêtre, le service s'arrête.

## 4. Téléphones des employés (Android)

1. Connecter le téléphone au **même Wi-Fi** que l'ordinateur.
2. Dans Chrome, saisir l'adresse indiquée par **Fichier › Adresse pour les téléphones…**, par exemple `http://192.168.1.100:3000`. Cette adresse n'est qu'un exemple : il faut utiliser celle affichée par le logiciel.
3. Se connecter, puis ouvrir le menu ⋮ de Chrome et choisir **Ajouter à l'écran d'accueil**.
4. **Pour envoyer sa position GPS** : utiliser l'adresse `https://…:3443` affichée par le logiciel. Toucher « Paramètres avancés », puis « Continuer » (certificat local), puis autoriser la localisation.

**Le téléphone ne se connecte pas ?**
- Le logiciel est-il ouvert sur l'ordinateur ? L'option « Accès depuis les téléphones » est-elle cochée ?
- Le Wi-Fi de l'ordinateur est-il en profil **Privé** ? (Paramètres Windows › Réseau et Internet › Wi-Fi › propriétés du réseau.)
- Les deux appareils sont-ils sur le même Wi-Fi ? Un réseau « invité » isole souvent les appareils entre eux.
- **Pour que l'adresse ne change pas**, la réserver dans l'interface de la box (réservation DHCP).

## 5. Sauvegardes

- **Une sauvegarde automatique est faite chaque jour** (20:00 par défaut). Si le logiciel était fermé à cette heure-là, elle est faite à l'ouverture suivante. Les 30 dernières sont conservées dans `C:\NLA\data\sauvegardes`, sous forme de fichiers `.nlabak`.
- **Copie sur une clé USB ou un disque** : dans *Paramètres › Sauvegarde automatique*, indiquer par exemple `E:\NLA-Sauvegardes`. La copie est faite à chaque sauvegarde lorsque le support est branché.
- **Restaurer** : dans la page *Sauvegardes*, utiliser **Importer un fichier** (depuis une clé USB, par exemple) puis **Restaurer**. Une sauvegarde de sécurité de l'état actuel est faite juste avant.
- **Changer d'ordinateur** : installer NLA sur le nouvel ordinateur, importer la dernière sauvegarde et la restaurer.
- Gardez toujours une copie **hors du bureau** (vol, incendie, panne du disque).

## 6. Où sont les fichiers ?

| Emplacement | Contenu |
|---|---|
| `C:\Program Files\NLA Management System` | Logiciel (remplacé lors des mises à jour) |
| `C:\NLA\data\pgdata` | Base de données PostgreSQL |
| `C:\NLA\data\sauvegardes` | Sauvegardes `.nlabak` |
| `C:\NLA\data\console.log`, `serveur.log`, `postgres.log` | Journaux techniques |
| `C:\NLA\data\bureau.json` | Réglages de l'application (accès téléphones, port) |

La désinstallation **conserve** `C:\NLA\data`. Pour tout effacer, il faut supprimer ce dossier à la main, après avoir copié les sauvegardes ailleurs.

## 7. Mise à jour

Lancer le nouvel installateur par-dessus l'ancien. Les données sont conservées, et les évolutions de la base sont appliquées automatiquement à l'ouverture.

## 8. Plus tard : serveur en ligne (payant)

Quand le budget le permettra, le **même logiciel** pourra être placé sur un serveur Internet (VPS), pour un accès hors du Wi-Fi. Il suffira d'exporter une sauvegarde, de l'importer sur le serveur, et de faire pointer les téléphones vers la nouvelle adresse. Rien n'est à redévelopper (voir ARCHITECTURE.md § 7).

## 9. Pour les développeurs

```bash
# Prérequis : Node.js 22 et PostgreSQL 16+ (ou le mode embarqué ci-dessous)
npm install
cd server && cp .env.example .env              # adapter DATABASE_URL
npx prisma migrate deploy && npx prisma generate && npm run db:seed
npm run dev                                    # API sur :3000
cd ../web && npm run dev                       # interface sur :5173 (proxy /api)
cd ../server && npm test                       # tests d'intégration (base nla_test)

# Mode tout-en-un (PostgreSQL embarqué), comme sur Windows :
cd server && npm run build && DATA_DIR=/tmp/nla node dist/src/lanceur.js

# Livrables Windows
bash scripts/construire-paquet-windows.sh      # release/NLA-Serveur.zip (Node + PostgreSQL inclus)
cd desktop && npm run build:windows            # installateur NSIS depuis Linux (mingw-w64 + nsis)
cd desktop && npx tauri build                  # ou directement sous Windows
```

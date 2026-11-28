# INSTALLATION – NLA MANAGEMENT SYSTEM

## A. Ordinateur du siège (serveur + poste de gestion)

### Configuration conseillée
- Windows 10 ou 11 64 bits, 8 Go de RAM, 20 Go libres, connecté au Wi-Fi/box de l'entreprise (câble Ethernet idéal).
- Un onduleur (coupures de courant) et une clé USB ou un disque externe pour les sauvegardes.

### Étape 1 – Installer PostgreSQL (gratuit, une seule fois)
1. Télécharger **PostgreSQL 16 pour Windows x86-64** : https://www.enterprisedb.com/downloads/postgres-postgresql-downloads
2. Lancer l'installateur, garder les options par défaut (port **5432**).
3. Choisir et **noter** le mot de passe du superutilisateur `postgres`. Stack Builder n'est pas nécessaire.

### Étape 2 – Installer NLA

**Option 1 – installateur** `NLA Management System_1.0.0_x64-setup.exe`
1. Lancer l'installateur et accepter la demande d'autorisation administrateur.
2. À la question « Cet ordinateur est-il l'ordinateur SERVEUR du siège ? », répondre **Oui**.
3. Dans la fenêtre PowerShell : saisir le mot de passe `postgres`, puis le mot de passe initial du compte `admin` (ou Entrée pour `Admin2026`).
4. Le script crée la base, applique les migrations, ouvre le pare-feu, crée la tâche « NLA Serveur » (démarrage automatique) et affiche l'adresse à donner aux employés.

**Option 2 – paquet serveur** `NLA-Serveur.zip` (sans l'application de bureau)
1. Décompresser le paquet, puis double-cliquer sur `INSTALLER.cmd`.
2. Suivre les mêmes questions. L'application est copiée dans `C:\NLA\serveur`.
3. Ouvrir ensuite http://localhost:3000 dans Edge ou Chrome.

### Étape 3 – Premier lancement
- Ouvrir **NLA Management System** (menu Démarrer), puis se connecter avec `admin` et le mot de passe initial. Choisir ensuite un mot de passe personnel.
- **Paramètres** : vérifier le nom, le téléphone officiel (+226 73 12 26 12), l'adresse, l'IFU et le RCCM.
- **Prestations & tarifs** : saisir les tarifs du siège (aucun tarif n'est prédéfini) ; vérifier le prix du vêtement ordinaire (50 FCFA).
- **Personnel** : créer les employés, puis, dans **Utilisateurs & rôles**, leur compte (identifiant + mot de passe initial). Pour un agent mobile, il faut **lier sa fiche employé**.
- **Tricycles** : enregistrer les tricycles et leur agent responsable.

### Fichiers et dossiers
| Emplacement | Contenu |
|---|---|
| `C:\NLA\serveur\app` | Application (remplacée lors des mises à jour) ; `.env` = configuration (conservé) |
| `C:\NLA\serveur\node` | Node.js portable |
| `C:\NLA\data\sauvegardes` | Sauvegardes de la base (`.dump`) |
| `C:\NLA\data\serveur.log`, `console.log` | Journaux du serveur |
| `C:\NLA\data\certs` | Certificat HTTPS local |

## B. Téléphones des employés (Android)

1. Connecter le téléphone au **même Wi-Fi** que l'ordinateur du siège.
2. Dans Chrome, ouvrir l'adresse affichée dans le menu **Accès téléphones** (exemple : `http://192.168.1.100:3000` ; cette adresse est un exemple à remplacer par l'adresse réelle de l'ordinateur).
3. Se connecter avec son identifiant. Menu ⋮ → **Ajouter à l'écran d'accueil**.
4. **Localisation GPS** : Chrome n'autorise le GPS qu'en connexion sécurisée. Utiliser l'adresse `https://192.168.x.x:3443`, toucher « Paramètres avancés » puis « Continuer » (certificat local), et autoriser la localisation.

**Adresse fixe** : dans l'interface de la box, réserver l'adresse IP de l'ordinateur du siège (réservation DHCP), pour qu'elle ne change pas.

**Le téléphone n'arrive pas à se connecter ?**
- L'ordinateur est-il allumé, et le serveur démarré ? Dans le menu Démarrer : NLA › Redémarrer le serveur NLA.
- Le réseau Wi-Fi de l'ordinateur doit être en profil **Privé** (Paramètres › Réseau › Wi-Fi › Propriétés).
- Le téléphone doit être sur le même Wi-Fi : un réseau « invité » isole souvent les appareils entre eux.

## C. Autre ordinateur de l'entreprise (poste client)
Installer `NLA Management System_…_setup.exe` et répondre **Non** à la question « serveur ». Au premier lancement, saisir l'adresse du serveur du siège, par exemple `http://192.168.1.100:3000`.

## D. Sauvegardes
- Une sauvegarde automatique est faite chaque jour, à l'heure réglée dans Paramètres (20:00 par défaut). Si l'ordinateur était éteint à cette heure-là, elle est rattrapée au démarrage suivant. Les 30 dernières sont conservées.
- **Copie sur un support externe** : dans `C:\NLA\serveur\app\.env`, renseigner par exemple `BACKUP_DIR_SECONDAIRE="E:/NLA-Sauvegardes"`, puis redémarrer le serveur. La copie est faite à chaque sauvegarde lorsque le support est branché.
- Menu **Sauvegardes** : sauvegarde immédiate, téléchargement d'un fichier, export complet en JSON, et restauration. Une sauvegarde de sécurité est faite automatiquement juste avant toute restauration.
- Une synchronisation n'est pas une sauvegarde : conservez régulièrement une copie **hors du bureau**.

## E. Mise à jour
Relancer le nouvel installateur, ou le nouveau `INSTALLER.cmd`. La configuration (`.env`) et les données sont conservées, et les nouvelles migrations sont appliquées automatiquement.

## F. Pour les développeurs

```bash
# Prérequis : Node.js 22, PostgreSQL 16
npm install
cd server && cp .env.example .env    # adapter DATABASE_URL
npx prisma migrate deploy && npx prisma generate && npm run db:seed
npm run dev                          # API sur :3000
cd ../web && npm run dev             # interface sur :5173 (proxy /api)
cd ../server && npm test             # tests d'intégration (base nla_test)
npm run demo:seed                    # données FICTIVES « DÉMO » (base de formation uniquement)
```

Construire les livrables Windows :
```bash
bash scripts/construire-paquet-windows.sh          # release/NLA-Serveur.zip
cd desktop && npx tauri build                       # sous Windows (MSVC)
cd desktop && npm run build:windows                 # depuis Linux (mingw-w64 + nsis)
```
Un workflow GitHub Actions (`.github/workflows/windows.yml`) construit les deux livrables sur une machine Windows.

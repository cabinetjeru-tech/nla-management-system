#!/usr/bin/env bash
# Construit le paquet serveur Windows autonome : release/NLA-Serveur (+ NLA-Serveur.zip)
#   app/   : serveur compilé, interface web compilée, migrations, dépendances de production (JavaScript pur)
#   node/  : Node.js portable pour Windows x64 (aucune installation de Node nécessaire)
#   PostgreSQL 17 pour Windows est inclus (paquet @embedded-postgres/windows-x64) : rien à installer à part.
# Peut être exécuté sous Linux, macOS ou Windows (Git Bash). Nécessite Internet (npm + nodejs.org).
set -euo pipefail
NODE_VERSION="${NODE_VERSION:-22.12.0}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
[ -n "$ROOT" ] && [ -f "$ROOT/package.json" ] || { echo "Racine du projet introuvable"; exit 1; }
REL="$ROOT/release"
OUT="$REL/NLA-Serveur"
CACHE="$REL/.cache"

echo "==> Compilation de l'interface et du serveur"
(cd "$ROOT/web" && npm run build)
(cd "$ROOT/server" && npx prisma generate >/dev/null && npm run build)

echo "==> Préparation de $OUT"
rm -rf "$REL/NLA-Serveur" "$REL/NLA-Serveur.zip"
mkdir -p "$OUT/app" "$OUT/node" "$CACHE"
cp -r "$ROOT/server/dist" "$ROOT/server/assets" "$OUT/app/"
mkdir -p "$OUT/app/prisma" && cp -r "$ROOT/server/prisma/migrations" "$OUT/app/prisma/"
cp -r "$ROOT/web/dist" "$OUT/app/web"
node -e '
  const p = require(process.argv[1]);
  const out = { name: "nla-serveur", version: p.version, private: true, type: "module", dependencies: p.dependencies };
  require("fs").writeFileSync(process.argv[2], JSON.stringify(out, null, 2));
' "$ROOT/server/package.json" "$OUT/app/package.json"
# --os/--cpu : installe les binaires Windows (PostgreSQL) même si la construction a lieu sous Linux
(cd "$OUT/app" && npm install --omit=dev --no-audit --no-fund --ignore-scripts --os=win32 --cpu=x64 >/dev/null)
[ -f "$OUT/app/node_modules/@embedded-postgres/windows-x64/native/bin/postgres.exe" ] || { echo "ERREUR : PostgreSQL Windows absent du paquet"; exit 1; }
rm -rf "$OUT/app/node_modules/@embedded-postgres/linux-"* "$OUT/app/node_modules/@embedded-postgres/darwin-"*
# Les dépendances sont en JavaScript pur (aucun module natif) : elles fonctionnent telles quelles sous Windows.
if find "$OUT/app/node_modules" -name "*.node" | grep -q .; then echo "ERREUR : module natif détecté"; exit 1; fi

echo "==> Node.js $NODE_VERSION pour Windows"
ZIP="$CACHE/node-v$NODE_VERSION-win-x64.zip"
[ -f "$ZIP" ] || curl -fsSL "https://nodejs.org/dist/v$NODE_VERSION/node-v$NODE_VERSION-win-x64.zip" -o "$ZIP"
unzip -q -j -o "$ZIP" "node-v$NODE_VERSION-win-x64/node.exe" -d "$OUT/node"

echo "==> Script de dépannage"
sed 's/$/\r/' "$ROOT/scripts/windows/demarrer-serveur-seul.cmd" > "$OUT/demarrer-serveur-seul.cmd"

echo "==> Archive"
if command -v zip >/dev/null; then (cd "$REL" && zip -qr NLA-Serveur.zip NLA-Serveur)
else (cd "$REL" && 7z a -tzip -bd NLA-Serveur.zip NLA-Serveur >/dev/null); fi
du -sh "$OUT" "$REL/NLA-Serveur.zip"
echo "Paquet prêt : $REL/NLA-Serveur.zip"

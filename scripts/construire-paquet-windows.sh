#!/usr/bin/env bash
# Construit le paquet serveur Windows autonome : release/NLA-Serveur (+ NLA-Serveur.zip)
#   app/   : serveur compilé, interface web compilée, migrations, dépendances de production (JavaScript pur)
#   node/  : Node.js portable pour Windows x64 (aucune installation de Node nécessaire)
#   scripts/ : installation, démarrage, désinstallation
# Peut être exécuté sous Linux, macOS ou Windows (Git Bash). Nécessite Internet (npm + nodejs.org).
set -euo pipefail
NODE_VERSION="${NODE_VERSION:-22.12.0}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
[ -n "$ROOT" ] && [ -f "$ROOT/package.json" ] || { echo "Racine du projet introuvable"; exit 1; }
REL="$ROOT/release"
OUT="$REL/NLA-Serveur"
CACHE="$REL/.cache"

echo "==> Compilation de l'interface et du serveur"
(cd "$ROOT/web" && npx tsc -b && npx vite build)
(cd "$ROOT/server" && npx prisma generate >/dev/null && npm run build)

echo "==> Préparation de $OUT"
rm -rf "$REL/NLA-Serveur" "$REL/NLA-Serveur.zip"
mkdir -p "$OUT/app" "$OUT/node" "$OUT/scripts" "$CACHE"
cp -r "$ROOT/server/dist" "$ROOT/server/assets" "$OUT/app/"
mkdir -p "$OUT/app/prisma" && cp -r "$ROOT/server/prisma/migrations" "$OUT/app/prisma/"
cp -r "$ROOT/web/dist" "$OUT/app/web"
node -e '
  const p = require(process.argv[1]);
  const out = { name: "nla-serveur", version: p.version, private: true, type: "module", dependencies: p.dependencies };
  require("fs").writeFileSync(process.argv[2], JSON.stringify(out, null, 2));
' "$ROOT/server/package.json" "$OUT/app/package.json"
(cd "$OUT/app" && npm install --omit=dev --no-audit --no-fund --ignore-scripts >/dev/null)
# Les dépendances sont en JavaScript pur (aucun module natif) : elles fonctionnent telles quelles sous Windows.
if find "$OUT/app/node_modules" -name "*.node" | grep -q .; then echo "ERREUR : module natif détecté"; exit 1; fi

echo "==> Node.js $NODE_VERSION pour Windows"
ZIP="$CACHE/node-v$NODE_VERSION-win-x64.zip"
[ -f "$ZIP" ] || curl -fsSL "https://nodejs.org/dist/v$NODE_VERSION/node-v$NODE_VERSION-win-x64.zip" -o "$ZIP"
unzip -q -j -o "$ZIP" "node-v$NODE_VERSION-win-x64/node.exe" -d "$OUT/node"

echo "==> Scripts Windows (UTF-8 avec BOM pour PowerShell, fins de ligne CRLF)"
for f in "$ROOT"/scripts/windows/*.ps1; do printf '\xEF\xBB\xBF' > "$OUT/scripts/$(basename "$f")"; sed 's/$/\r/' "$f" >> "$OUT/scripts/$(basename "$f")"; done
for f in "$ROOT"/scripts/windows/*.cmd; do sed 's/$/\r/' "$f" > "$OUT/$(basename "$f")"; done
mv "$OUT/redemarrer-serveur.cmd" "$OUT/scripts/"
cat > "$OUT/INSTALLER.cmd" <<'EOF'
@echo off
rem Lance l'installation du serveur NLA (droits administrateur demandés)
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\installer-serveur.ps1"
EOF
sed -i 's/$/\r/' "$OUT/INSTALLER.cmd"
cp "$ROOT/INSTALLATION.md" "$OUT/LISEZ-MOI-INSTALLATION.md" 2>/dev/null || true

echo "==> Archive"
(cd "$REL" && zip -qr NLA-Serveur.zip NLA-Serveur)
du -sh "$OUT" "$REL/NLA-Serveur.zip"
echo "Paquet prêt : $REL/NLA-Serveur.zip"

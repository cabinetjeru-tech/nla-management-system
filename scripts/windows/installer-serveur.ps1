<#
  NLA MANAGEMENT SYSTEM – Installation / mise à jour du serveur local (ordinateur du siège)
  - copie l'application dans C:\NLA\serveur (les données de C:\NLA\data sont conservées)
  - crée la base PostgreSQL locale « nla_db » et son utilisateur « nla »
  - applique les migrations et initialise les rôles + le compte administrateur
  - ouvre les ports 3000 (HTTP) et 3443 (HTTPS) dans le pare-feu Windows (réseau privé)
  - enregistre une tâche planifiée « NLA Serveur » lancée au démarrage de l'ordinateur
  Prérequis : PostgreSQL 16 (ou plus) installé (https://www.postgresql.org/download/windows/).
#>
param([string]$Racine = "C:\NLA", [int]$Port = 3000, [int]$PortHttps = 3443)
$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

# ── Droits administrateur
$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $admin) {
  Start-Process powershell.exe -Verb RunAs -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`""
  exit
}
function Etape($m) { Write-Host "`n=== $m" -ForegroundColor Green }
function Erreur($m) { Write-Host "`n[ERREUR] $m" -ForegroundColor Red; Read-Host "Appuyez sur Entrée pour fermer"; exit 1 }

$Source = Split-Path -Parent $PSScriptRoot           # dossier du paquet (contient app\ et node\)
$Serveur = Join-Path $Racine "serveur"
$Data = Join-Path $Racine "data"
New-Item -ItemType Directory -Force -Path $Serveur, $Data, (Join-Path $Data "sauvegardes") | Out-Null

Etape "1/7 Copie de l'application dans $Serveur"
$tache = Get-ScheduledTask -TaskName "NLA Serveur" -ErrorAction SilentlyContinue
if ($tache) { Stop-ScheduledTask -TaskName "NLA Serveur" -ErrorAction SilentlyContinue; Start-Sleep 2 }
Get-Process node -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "$Serveur*" } | Stop-Process -Force -ErrorAction SilentlyContinue
if ($Source -and (Resolve-Path $Source).Path -ne (Resolve-Path $Serveur).Path) {
  robocopy $Source $Serveur /E /NFL /NDL /NJH /NJS /XF .env | Out-Null
  if ($LASTEXITCODE -ge 8) { Erreur "Copie des fichiers impossible (robocopy $LASTEXITCODE)" }
}
$Node = Join-Path $Serveur "node\node.exe"
if (-not (Test-Path $Node)) { $Node = (Get-Command node -ErrorAction SilentlyContinue).Source }
if (-not $Node) { Erreur "Node.js introuvable (ni dans le paquet, ni sur l'ordinateur)." }
$App = Join-Path $Serveur "app"
$EnvFile = Join-Path $App ".env"

Etape "2/7 Recherche de PostgreSQL"
$pgBin = Get-ChildItem "C:\Program Files\PostgreSQL\*\bin\psql.exe" -ErrorAction SilentlyContinue | Sort-Object { [int]($_.Directory.Parent.Name -replace '\D','') } -Descending | Select-Object -First 1
if (-not $pgBin) {
  Write-Host "PostgreSQL n'est pas installé sur cet ordinateur." -ForegroundColor Yellow
  Write-Host "1. Téléchargez l'installateur PostgreSQL 16 pour Windows : https://www.enterprisedb.com/downloads/postgres-postgresql-downloads"
  Write-Host "2. Installez-le (notez le mot de passe du superutilisateur « postgres », port 5432)."
  Write-Host "3. Relancez ce script : menu Démarrer > NLA > Configurer le serveur NLA."
  Read-Host "Appuyez sur Entrée pour fermer"; exit 2
}
$PgDir = $pgBin.Directory.FullName
Write-Host "PostgreSQL trouvé : $PgDir"
Get-Service -Name "postgresql*" -ErrorAction SilentlyContinue | Where-Object Status -ne Running | Start-Service -ErrorAction SilentlyContinue

Etape "3/7 Base de données"
if (Test-Path $EnvFile) {
  Write-Host "Configuration existante conservée ($EnvFile)."
} else {
  $sec = Read-Host "Mot de passe du superutilisateur PostgreSQL « postgres »" -AsSecureString
  $env:PGPASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))
  $psql = Join-Path $PgDir "psql.exe"
  & $psql -U postgres -h localhost -p 5432 -tAc "SELECT 1" | Out-Null
  if ($LASTEXITCODE -ne 0) { Erreur "Connexion à PostgreSQL impossible : vérifiez le mot de passe « postgres »." }
  $alnum = [char[]](48..57 + 65..90 + 97..122)
  $mdpNla = -join (1..24 | ForEach-Object { $alnum | Get-Random })
  $existe = & $psql -U postgres -h localhost -tAc "SELECT 1 FROM pg_roles WHERE rolname='nla'"
  if ($existe -eq "1") { & $psql -U postgres -h localhost -c "ALTER ROLE nla WITH LOGIN PASSWORD '$mdpNla'" | Out-Null }
  else { & $psql -U postgres -h localhost -c "CREATE ROLE nla WITH LOGIN PASSWORD '$mdpNla'" | Out-Null }
  $db = & $psql -U postgres -h localhost -tAc "SELECT 1 FROM pg_database WHERE datname='nla_db'"
  if ($db -ne "1") { & $psql -U postgres -h localhost -c "CREATE DATABASE nla_db OWNER nla ENCODING 'UTF8' TEMPLATE template0" | Out-Null }
  Remove-Item Env:\PGPASSWORD
  $jwt = -join (1..64 | ForEach-Object { $alnum | Get-Random })
  $DataF = $Data -replace '\\','/'; $PgF = $PgDir -replace '\\','/'; $WebF = (Join-Path $App "web") -replace '\\','/'
  @"
DATABASE_URL="postgresql://nla:$mdpNla@localhost:5432/nla_db?schema=public"
JWT_SECRET="$jwt"
HOST=0.0.0.0
PORT=$Port
HTTPS_PORT=$PortHttps
DATA_DIR="$DataF"
PG_BIN_DIR="$PgF"
WEB_DIST="$WebF"
# Dossier de copie des sauvegardes sur un support externe (ex. E:/NLA-Sauvegardes) :
BACKUP_DIR_SECONDAIRE=""
"@ | Set-Content -Path $EnvFile -Encoding UTF8
  Write-Host "Base « nla_db » prête. Configuration écrite dans $EnvFile"
}

Etape "4/7 Migrations et initialisation"
$premier = -not (Test-Path (Join-Path $Data ".initialise"))
if ($premier) {
  $mdpAdmin = Read-Host "Mot de passe initial du compte « admin » (Entrée = Admin2026, à changer à la 1re connexion)"
  if ($mdpAdmin) { $env:ADMIN_MOT_DE_PASSE = $mdpAdmin }
}
Push-Location $App
& $Node "dist\src\outils\migrer.js" "prisma\migrations" "--initialiser"
$code = $LASTEXITCODE
Pop-Location
Remove-Item Env:\ADMIN_MOT_DE_PASSE -ErrorAction SilentlyContinue
if ($code -ne 0) { Erreur "Échec des migrations." }
New-Item -ItemType File -Force -Path (Join-Path $Data ".initialise") | Out-Null

Etape "5/7 Pare-feu Windows (réseau privé)"
netsh advfirewall firewall delete rule name="NLA Management System" | Out-Null
netsh advfirewall firewall add rule name="NLA Management System" dir=in action=allow protocol=TCP localport="$Port,$PortHttps" profile=private,domain | Out-Null
Write-Host "Ports $Port et $PortHttps ouverts pour les réseaux privés."
$profils = Get-NetConnectionProfile -ErrorAction SilentlyContinue | Where-Object NetworkCategory -eq "Public"
if ($profils) { Write-Host "ATTENTION : le réseau « $($profils[0].Name) » est classé PUBLIC. Passez-le en PRIVÉ (Paramètres > Réseau > Wi-Fi > Propriétés) pour que les téléphones puissent se connecter." -ForegroundColor Yellow }

Etape "6/7 Démarrage automatique (tâche planifiée « NLA Serveur »)"
$cmd = Join-Path $Serveur "demarrer-serveur.cmd"
$action = New-ScheduledTaskAction -Execute "cmd.exe" -Argument "/c `"$cmd`"" -WorkingDirectory $App
$trigger = New-ScheduledTaskTrigger -AtStartup
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -StartWhenAvailable
$principal = New-ScheduledTaskPrincipal -UserId "SYSTEM" -LogonType ServiceAccount -RunLevel Highest
Register-ScheduledTask -TaskName "NLA Serveur" -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Force | Out-Null
Start-ScheduledTask -TaskName "NLA Serveur"

Etape "7/7 Vérification"
$ok = $false
for ($i = 0; $i -lt 30; $i++) {
  try { Invoke-RestMethod "http://localhost:$Port/api/sante" -TimeoutSec 2 | Out-Null; $ok = $true; break } catch { Start-Sleep 2 }
}
if (-not $ok) { Erreur "Le serveur ne répond pas. Consultez $Data\console.log et $Data\serveur.log" }
Write-Host "`nNLA MANAGEMENT SYSTEM est opérationnel." -ForegroundColor Green
Write-Host "Sur cet ordinateur : http://localhost:$Port"
Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -notlike "127.*" -and $_.IPAddress -notlike "169.254.*" } | ForEach-Object {
  Write-Host "Téléphones (même Wi-Fi) : http://$($_.IPAddress):$Port    (localisation GPS : https://$($_.IPAddress):$PortHttps)" -ForegroundColor Cyan
}
Write-Host "Conseil : réservez l'adresse IP de cet ordinateur dans la box Wi-Fi pour qu'elle ne change pas."
Read-Host "`nAppuyez sur Entrée pour fermer"

<# Retire la tâche planifiée et la règle de pare-feu. Les données (C:\NLA\data) et la base PostgreSQL sont CONSERVÉES. #>
$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $admin) { Start-Process powershell.exe -Verb RunAs -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`""; exit }
Stop-ScheduledTask -TaskName "NLA Serveur" -ErrorAction SilentlyContinue
Unregister-ScheduledTask -TaskName "NLA Serveur" -Confirm:$false -ErrorAction SilentlyContinue
Get-Process node -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "C:\NLA\serveur*" } | Stop-Process -Force -ErrorAction SilentlyContinue
netsh advfirewall firewall delete rule name="NLA Management System" | Out-Null
Write-Host "Service NLA retiré. Les données (C:\NLA\data) et la base PostgreSQL « nla_db » ont été conservées."
Read-Host "Appuyez sur Entrée pour fermer"

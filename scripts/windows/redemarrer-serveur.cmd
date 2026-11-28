@echo off
rem Redémarre le serveur NLA (à lancer en tant qu'administrateur)
schtasks /End /TN "NLA Serveur"
timeout /t 3 /nobreak >nul
schtasks /Run /TN "NLA Serveur"
echo Serveur NLA redémarré.
pause

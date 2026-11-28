@echo off
rem NLA - lance le serveur sans l'application de bureau (usage avance / depannage).
rem Les donnees sont dans C:\NLA\data, comme avec l'application.
cd /d "%~dp0app"
set DATA_DIR=C:\NLA\data
set WEB_DIST=%~dp0app\web
"%~dp0node\node.exe" dist\src\lanceur.js
pause

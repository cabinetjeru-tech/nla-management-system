@echo off
rem NLA MANAGEMENT SYSTEM - lancement du serveur local (used by scheduled task "NLA Serveur")
cd /d "%~dp0app"
if exist "%~dp0node\node.exe" (set NODE="%~dp0node\node.exe") else (set NODE=node)
%NODE% dist\src\main.js >> "C:\NLA\data\console.log" 2>&1

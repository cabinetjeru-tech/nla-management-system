; Hooks NSIS de l'installateur NLA (tout-en-un, aucune question technique)
!macro NSIS_HOOK_POSTINSTALL
  DetailPrint "Installation du serveur local NLA…"
  RMDir /r "$INSTDIR\NLA-Serveur"
  nsExec::ExecToLog 'tar.exe -xf "$INSTDIR\NLA-Serveur.zip" -C "$INSTDIR"'
  Pop $0
  ${If} $0 != 0
    nsExec::ExecToLog 'powershell.exe -NoProfile -Command "Expand-Archive -Force -LiteralPath $\'$INSTDIR\NLA-Serveur.zip$\' -DestinationPath $\'$INSTDIR$\'"'
  ${EndIf}
  Delete "$INSTDIR\NLA-Serveur.zip"
  ; Dossier des données, accessible à tous les utilisateurs de l'ordinateur (conservé à la désinstallation)
  CreateDirectory "C:\NLA\data\sauvegardes"
  nsExec::ExecToLog 'icacls "C:\NLA" /grant *S-1-5-32-545:(OI)(CI)M /T /Q'
  ; Pare-feu : autorise les téléphones du réseau Wi-Fi (profil privé) à joindre le serveur NLA
  nsExec::ExecToLog 'netsh advfirewall firewall delete rule name="NLA Management System"'
  nsExec::ExecToLog 'netsh advfirewall firewall add rule name="NLA Management System" dir=in action=allow program="$INSTDIR\NLA-Serveur\node\node.exe" enable=yes profile=private,domain'
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  nsExec::ExecToLog 'netsh advfirewall firewall delete rule name="NLA Management System"'
  nsExec::ExecToLog 'reg delete "HKCU\Software\Microsoft\Windows\CurrentVersion\Run" /v "NLA Management System" /f'
  RMDir /r "$INSTDIR\NLA-Serveur"
!macroend

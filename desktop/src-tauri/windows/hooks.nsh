; Hooks NSIS de l'installateur NLA : décompression du paquet serveur puis configuration éventuelle
!macro NSIS_HOOK_POSTINSTALL
  DetailPrint "Décompression du serveur NLA…"
  RMDir /r "$INSTDIR\NLA-Serveur"
  nsExec::ExecToLog 'tar.exe -xf "$INSTDIR\NLA-Serveur.zip" -C "$INSTDIR"'
  Pop $0
  ${If} $0 != 0
    nsExec::ExecToLog 'powershell.exe -NoProfile -Command "Expand-Archive -Force -LiteralPath $\'$INSTDIR\NLA-Serveur.zip$\' -DestinationPath $\'$INSTDIR$\'"'
  ${EndIf}
  CreateDirectory "$SMPROGRAMS\NLA"
  CreateShortCut "$SMPROGRAMS\NLA\Configurer le serveur NLA.lnk" "$INSTDIR\NLA-Serveur\INSTALLER.cmd"
  CreateShortCut "$SMPROGRAMS\NLA\Redemarrer le serveur NLA.lnk" "$INSTDIR\NLA-Serveur\scripts\redemarrer-serveur.cmd"
  MessageBox MB_ICONQUESTION|MB_YESNO "Cet ordinateur est-il l'ordinateur SERVEUR du siège ?$\r$\n$\r$\nOui : configuration de la base PostgreSQL et du service NLA (PostgreSQL doit être installé).$\r$\nNon : poste client qui se connectera au serveur du siège." IDNO nla_fin
    ExecWait 'powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$INSTDIR\NLA-Serveur\scripts\installer-serveur.ps1"'
  nla_fin:
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  IfFileExists "C:\NLA\serveur\scripts\desinstaller-serveur.ps1" 0 +2
    ExecWait 'powershell.exe -NoProfile -ExecutionPolicy Bypass -File "C:\NLA\serveur\scripts\desinstaller-serveur.ps1"'
  RMDir /r "$INSTDIR\NLA-Serveur"
  RMDir /r "$SMPROGRAMS\NLA"
!macroend

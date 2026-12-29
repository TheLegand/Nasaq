# Leave the user's preference intact on upgrades and when another copy owns it.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    Push $0
    ReadRegStr $0 HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "com.nasaq.desktop"
    ${if} $0 == '"$INSTDIR\${APP_EXECUTABLE_FILENAME}"'
    ${orIf} $0 == "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
      DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "com.nasaq.desktop"
      DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "com.nasaq.desktop"
    ${endIf}
    Pop $0
    ClearErrors
  ${endIf}
!macroend

; Offers the program under "Open with" for .mht and .mhtml. The default program stays unchanged.
!macro customInstall
  WriteRegStr SHELL_CONTEXT "Software\Classes\MHT-PDF.Archive" "" "MHT/MHTML"
  WriteRegStr SHELL_CONTEXT "Software\Classes\MHT-PDF.Archive\Application" "ApplicationName" "${SHORTCUT_NAME}"
  WriteRegStr SHELL_CONTEXT "Software\Classes\MHT-PDF.Archive\DefaultIcon" "" "$INSTDIR\${APP_EXECUTABLE_FILENAME},0"
  WriteRegStr SHELL_CONTEXT "Software\Classes\MHT-PDF.Archive\shell\open\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%1"'
  WriteRegStr SHELL_CONTEXT "Software\Classes\.mht\OpenWithProgids" "MHT-PDF.Archive" ""
  WriteRegStr SHELL_CONTEXT "Software\Classes\.mhtml\OpenWithProgids" "MHT-PDF.Archive" ""
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend

!macro customUnInstall
  DeleteRegValue SHELL_CONTEXT "Software\Classes\.mht\OpenWithProgids" "MHT-PDF.Archive"
  DeleteRegValue SHELL_CONTEXT "Software\Classes\.mhtml\OpenWithProgids" "MHT-PDF.Archive"
  DeleteRegKey SHELL_CONTEXT "Software\Classes\MHT-PDF.Archive"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend

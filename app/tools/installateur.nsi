; Installateur Windows, pour l'utilisateur seul : ni mot de passe ni droits d'administrateur.
; makensis -DVERSION=0.1.0 -DBUILD=dossier -DICONE=icon.ico -DSORTIE=fichier.exe installateur.nsi
Unicode true
SetCompressor /SOLID lzma
!include MUI2.nsh
!include LogicLib.nsh
Name "Compagnon"
OutFile "${SORTIE}"
InstallDir "$LOCALAPPDATA\Programs\Compagnon"
RequestExecutionLevel user
!define MUI_ICON "${ICONE}"
!define MUI_FINISHPAGE_RUN "$INSTDIR\Compagnon.exe"
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "French"
!define FICHE "Software\Microsoft\Windows\CurrentVersion\Uninstall\Compagnon"

Section
  SetOutPath "$INSTDIR"
  ClearErrors
  File "/oname=Compagnon.exe" "${BUILD}/compagnon.exe"
  ${If} ${Errors}
    MessageBox MB_OK "Quitte d'abord le compagnon (clic droit, croix), puis relance l'installation." /SD IDOK
    Abort
  ${EndIf}
  File "${BUILD}/WebView2Loader.dll"
  WriteUninstaller "$INSTDIR\Desinstaller.exe"
  CreateShortcut "$SMPROGRAMS\Compagnon.lnk" "$INSTDIR\Compagnon.exe"
  WriteRegStr HKCU "${FICHE}" "DisplayName" "Compagnon"
  WriteRegStr HKCU "${FICHE}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${FICHE}" "DisplayIcon" "$INSTDIR\Compagnon.exe"
  WriteRegStr HKCU "${FICHE}" "UninstallString" '"$INSTDIR\Desinstaller.exe"'
  WriteRegDWORD HKCU "${FICHE}" "NoModify" 1
  WriteRegDWORD HKCU "${FICHE}" "NoRepair" 1
SectionEnd

Section "Uninstall"
  Delete "$INSTDIR\Compagnon.exe"
  Delete "$INSTDIR\WebView2Loader.dll"
  Delete "$INSTDIR\Desinstaller.exe"
  RMDir "$INSTDIR"
  Delete "$SMPROGRAMS\Compagnon.lnk"
  DeleteRegKey HKCU "${FICHE}"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Compagnon"
SectionEnd

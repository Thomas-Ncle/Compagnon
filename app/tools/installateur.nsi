; Installateur Windows, pour l'utilisateur seul : ni mot de passe ni droits d'administrateur.
; makensis -DVERSION=0.1.0 -DBUILD=dossier -DICONE=icon.ico -DLICENCE=LICENSE -DSORTIE=fichier.exe installateur.nsi
Unicode true
SetCompressor /SOLID lzma
!include MUI2.nsh
!include LogicLib.nsh
!include FileFunc.nsh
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
  ${GetParameters} $0
  ClearErrors
  ${GetOptions} $0 "/MAJ" $1 ; lancé par le compagnon lui-même, qui est en train de se fermer
  ${If} ${Errors}
    StrCpy $1 0
    StrCpy $2 1 ; essais
  ${Else}
    StrCpy $1 1
    StrCpy $2 60
  ${EndIf}
  StrCpy $3 0 ; remplacé
  SetOverwrite try
  ${DoWhile} $2 > 0
    ClearErrors
    File "/oname=Compagnon.exe" "${BUILD}/compagnon.exe"
    ${IfNot} ${Errors}
      StrCpy $3 1
      ${Break}
    ${EndIf}
    IntOp $2 $2 - 1
    Sleep 500
  ${Loop}
  ${If} $3 = 0
    ${If} $1 = 1
      Exec '"$INSTDIR\Compagnon.exe"' ; l'ancienne version, restée en place
    ${EndIf}
    MessageBox MB_OK "Quitte d'abord le compagnon (clic droit, croix), puis relance l'installation." /SD IDOK
    Abort
  ${EndIf}
  File "${BUILD}/WebView2Loader.dll"
  File "/oname=LICENSE.txt" "${LICENCE}"
  WriteUninstaller "$INSTDIR\Desinstaller.exe"
  CreateShortcut "$SMPROGRAMS\Compagnon.lnk" "$INSTDIR\Compagnon.exe"
  WriteRegStr HKCU "${FICHE}" "DisplayName" "Compagnon"
  WriteRegStr HKCU "${FICHE}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${FICHE}" "DisplayIcon" "$INSTDIR\Compagnon.exe"
  WriteRegStr HKCU "${FICHE}" "UninstallString" '"$INSTDIR\Desinstaller.exe"'
  WriteRegDWORD HKCU "${FICHE}" "NoModify" 1
  WriteRegDWORD HKCU "${FICHE}" "NoRepair" 1
  ReadRegStr $4 HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Compagnon"
  ${If} $4 != "" ; le lancement automatique visait peut-être une copie venue du .zip
    WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Compagnon" '"$INSTDIR\Compagnon.exe"'
  ${EndIf}
  ${If} $1 = 1
    Exec '"$INSTDIR\Compagnon.exe"'
  ${EndIf}
SectionEnd

Section "Uninstall"
  Delete "$INSTDIR\Compagnon.exe"
  Delete "$INSTDIR\WebView2Loader.dll"
  Delete "$INSTDIR\LICENSE.txt"
  Delete "$INSTDIR\Desinstaller.exe"
  RMDir "$INSTDIR"
  Delete "$SMPROGRAMS\Compagnon.lnk"
  DeleteRegKey HKCU "${FICHE}"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Compagnon"
SectionEnd

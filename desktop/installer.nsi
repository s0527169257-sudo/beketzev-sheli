; מתקין Windows ל„בקצב שלי” — נבנה עם makensis (גם על Linux)
Unicode true
ManifestDPIAware true
!include "MUI2.nsh"
!include "FileFunc.nsh"
!define APPNAME "בקצב שלי"
!define EXE "BeketzevSheli.exe"
!define REGKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\BeketzevSheli"
!ifndef VERSION
  !define VERSION "2.0.0"
!endif
Name "${APPNAME}"
OutFile "dist\BeketzevSheli-Setup.exe"
InstallDir "$LOCALAPPDATA\Programs\BeketzevSheli"
InstallDirRegKey HKCU "${REGKEY}" "InstallLocation"
RequestExecutionLevel user
SetCompressor /SOLID lzma
BrandingText "${APPNAME} ${VERSION}"
VIProductVersion "${VERSION}.0"
VIAddVersionKey /LANG=1037 "ProductName" "${APPNAME}"
VIAddVersionKey /LANG=1037 "FileDescription" "התקנת ${APPNAME}"
VIAddVersionKey /LANG=1037 "FileVersion" "${VERSION}"
VIAddVersionKey /LANG=1037 "ProductVersion" "${VERSION}"
VIAddVersionKey /LANG=1037 "CompanyName" "BeketzevSheli"
VIAddVersionKey /LANG=1037 "LegalCopyright" "BeketzevSheli"
!define MUI_ICON "build\icon.ico"
!define MUI_UNICON "build\icon.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "ברוכים הבאים להתקנת ${APPNAME}"
!define MUI_WELCOMEPAGE_TEXT "ההתקנה תעתיק את ${APPNAME} למחשב ותיצור סמל בשולחן העבודה ובתפריט „התחל”.$\r$\n$\r$\nהאפליקציה עובדת גם בלי אינטרנט. היומן וההגדרות נשמרים בתיקיית המשתמש שלך, בנפרד מקובצי ההתקנה — כך שהתקנת גרסה חדשה לא תמחק אותם.$\r$\n$\r$\nלחצו „הבא” כדי להמשיך."
!define MUI_FINISHPAGE_RUN "$INSTDIR\${EXE}"
!define MUI_FINISHPAGE_RUN_TEXT "לפתוח את ${APPNAME} עכשיו"
!define MUI_FINISHPAGE_SHOWREADME "$INSTDIR\קרא-אותי.txt"
!define MUI_FINISHPAGE_SHOWREADME_TEXT "להציג הוראות קצרות"
!define MUI_FINISHPAGE_SHOWREADME_NOTCHECKED
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Hebrew"

Section "${APPNAME} (חובה)" SecMain
  SectionIn RO
  ; סגירת גרסה פתוחה לפני עדכון
  nsExec::Exec 'taskkill /IM "${EXE}" /F'
  Sleep 500
  ; מחיקת קובצי התוכנה הישנים בלבד — הנתונים האישיים נמצאים ב־%APPDATA%\BeketzevSheli ואינם נמחקים
  RMDir /r "$INSTDIR\resources"
  RMDir /r "$INSTDIR\locales"
  SetOutPath "$INSTDIR"
  File /r "dist\win-unpacked\*.*"
  File "build\icon.ico"
  File "/oname=קרא-אותי.txt" "build\readme-he.txt"
  CreateDirectory "$SMPROGRAMS\${APPNAME}"
  CreateShortCut "$SMPROGRAMS\${APPNAME}\${APPNAME}.lnk" "$INSTDIR\${EXE}" "" "$INSTDIR\${EXE}" 0 SW_SHOWNORMAL "" "${APPNAME}"
  CreateShortCut "$SMPROGRAMS\${APPNAME}\הסרת ${APPNAME}.lnk" "$INSTDIR\Uninstall.exe"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  WriteRegStr HKCU "${REGKEY}" "DisplayName" "${APPNAME}"
  WriteRegStr HKCU "${REGKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${REGKEY}" "Publisher" "BeketzevSheli"
  WriteRegStr HKCU "${REGKEY}" "DisplayIcon" "$INSTDIR\${EXE},0"
  WriteRegStr HKCU "${REGKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${REGKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${REGKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${REGKEY}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  WriteRegDWORD HKCU "${REGKEY}" "EstimatedSize" "$0"
SectionEnd

Section "סמל בשולחן העבודה" SecDesktop
  CreateShortCut "$DESKTOP\${APPNAME}.lnk" "$INSTDIR\${EXE}" "" "$INSTDIR\${EXE}" 0 SW_SHOWNORMAL "" "${APPNAME}"
SectionEnd

LangString DESC_Main ${LANG_HEBREW} "קובצי האפליקציה וקיצור דרך בתפריט „התחל”."
LangString DESC_Desktop ${LANG_HEBREW} "סמל „בקצב שלי” בשולחן העבודה — לחיצה כפולה פותחת את האפליקציה."
!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
  !insertmacro MUI_DESCRIPTION_TEXT ${SecMain} $(DESC_Main)
  !insertmacro MUI_DESCRIPTION_TEXT ${SecDesktop} $(DESC_Desktop)
!insertmacro MUI_FUNCTION_DESCRIPTION_END

Section "Uninstall"
  nsExec::Exec 'taskkill /IM "${EXE}" /F'
  Sleep 500
  Delete "$DESKTOP\${APPNAME}.lnk"
  RMDir /r "$SMPROGRAMS\${APPNAME}"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "${REGKEY}"
  ; הנתונים האישיים (%APPDATA%\BeketzevSheli) נשארים — כדי למחוק אותם יש להשתמש ב„מחיקת כל המידע” בתוך האפליקציה
SectionEnd

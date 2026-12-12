@echo off
chcp 65001 >nul
setlocal
title DON DEP THU MUC BAU PIZZA
set "PROJECT=D:\SUNSWaGz\auto-content-studio"
set "ARCHIVE=%PROJECT%\_DO_CU_LAUNCHER"

if not exist "%PROJECT%\package.json" (
  echo Khong tim thay dung thu muc du an.
  pause
  exit /b 1
)

if not exist "%ARCHIVE%" mkdir "%ARCHIVE%"

echo.
echo Se giu lai ma nguon, du lieu va 2 file can thiet:
echo   start_auto_content_studio.bat
echo   MO_BAU_PIZZA.url (shortcut mo localhost)
echo   DUNG_SERVER.bat
echo   .env.local, package.json, node_modules, .next, src, supabase, scripts, logs
echo.
echo Cac launcher cu va tai lieu trung lap se duoc chuyen vao _DO_CU_LAUNCHER
echo (khong xoa vinh vien, co the khoi phuc neu can).
echo.
pause

for %%F in (
  "CAI_DAT_KHOI_DONG_WINDOWS.bat"
  "DON_DEP_LAUNCHER_CU.bat"
  "GO_BAU_PIZZA.url"
  "GO_CAI_DAT_LAI.txt"
  "HUONG_DAN.txt"
  "RUN_SERVER_HIDDEN.cmd"
  "START_SERVER_HIDDEN.bat"
  "Start-Hidden.vbs"
  "Start-Server-Hidden.ps1"
  "GO_CAI_DAT_CHAY_NEN.bat"
  "GO_CAI_DAT_CHAY_NEN.txt"
  "CAI_DAT_CHAY_NEN.bat"
  "CHAY_THU_HIEN_LOI.bat"
  "Start_AutoContentStudio_Tray.vbs"
  "AutoContentStudio-Tray.ps1"
  "Install-Background.ps1"
  "Install-Startup.ps1"
  "Run-Background.ps1"
  "Start-Server.ps1"
  "HUONG_DAN_CHAY_NEN.txt"
  "README-CAP-NHAT.txt"
  "README-V3.txt"
) do (
  if exist "%PROJECT%\%%~F" move /Y "%PROJECT%\%%~F" "%ARCHIVE%\" >nul
)

if exist "%PROJECT%\_launcher-cu-backup" (
  if not exist "%ARCHIVE%\_launcher-cu-backup" move "%PROJECT%\_launcher-cu-backup" "%ARCHIVE%\" >nul
)

attrib +h "%ARCHIVE%" 2>nul

echo.
echo DON DEP XONG.
echo File cu duoc cat vao thu muc an: %ARCHIVE%
echo Khong sua .env.local va khong xoa ma nguon.
echo Hay giu lai start_auto_content_studio.bat de chay app.
echo.
pause

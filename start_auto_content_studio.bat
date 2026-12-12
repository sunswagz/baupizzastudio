@echo off
setlocal
cd /d "%~dp0"
title Bầu Pizza - Auto Content Studio

where node >nul 2>nul
if errorlevel 1 (
  echo [LOI] Chua tim thay Node.js.
  pause
  exit /b 1
)
if not exist package.json (
  echo [LOI] Hay dat file BAT nay trong thu muc goc auto-content-studio.
  pause
  exit /b 1
)
if not exist .env.local (
  echo [LOI] Khong tim thay .env.local. Hay dat file nay trong thu muc goc project.
  pause
  exit /b 1
)
if not exist node_modules (
  echo Dang cai cac goi can thiet lan dau...
  call npm install
  if errorlevel 1 (
    echo [LOI] npm install that bai.
    pause
    exit /b 1
  )
)

echo.
echo ==============================================
echo   BAU PIZZA - AUTO CONTENT STUDIO
echo ==============================================
echo.
echo Dang khoi dong bo lap lich rieng...
start "Bau Pizza Scheduler" cmd /k "cd /d ""%~dp0"" && node scripts\local-scheduler.mjs"

echo Dang khoi dong Next.js...
echo Khong dong cua so nay hoac cua so Scheduler neu muon lich chay.
echo.
timeout /t 3 >nul
start "" http://localhost:3000
call npm run dev

echo.
echo Ung dung Next.js da dung. Scheduler cung can duoc dung rieng.
pause

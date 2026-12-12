@echo off
setlocal
cd /d "%~dp0"
title Cai dat Bau Pizza Desktop
where node >nul 2>nul
if errorlevel 1 (
  echo [LOI] May chua cai Node.js. Hay cai Node.js LTS truoc.
  pause
  exit /b 1
)
echo ==============================================
echo   CAI DAT BAU PIZZA AUTO CONTENT STUDIO
 echo ==============================================
echo.
echo Buoc 1/3: Cai cac goi (can Internet o lan dau)...
call npm install
if errorlevel 1 goto fail
echo.
echo Buoc 2/3: Kiem tra ma nguon va dong goi...
call npm run desktop:dist
if errorlevel 1 goto fail
echo.
echo Buoc 3/3: Hoan tat.
echo Bo cai Windows nam trong thu muc release.
echo Cai file .exe vua tao. Khong xoa thu muc project cu va .env.local.
echo Lan dau mo app, neu duoc hoi cau hinh, hay mo thu muc cau hinh va copy .env.local vao do.
pause
exit /b 0
:fail
echo.
echo [LOI] Qua trinh dong goi that bai. Hay chup man hinh loi gui lai.
pause
exit /b 1

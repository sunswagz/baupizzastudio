@echo off
setlocal
cd /d "%~dp0"
if not exist .env.local (
  echo [LOI] Khong tim thay .env.local trong thu muc du an nay.
  pause
  exit /b 1
)
set "DEST=%APPDATA%\BauPizzaAutoContentStudio"
if not exist "%DEST%" mkdir "%DEST%"
if exist "%DEST%\.env.local" (
  echo Da co cau hinh Desktop. Khong ghi de de tranh mat khoa API.
  echo Neu muon cap nhat, hay tu sao luu va thay file tai:
  echo %DEST%\.env.local
  pause
  exit /b 0
)
copy /Y .env.local "%DEST%\.env.local" >nul
if errorlevel 1 (
  echo [LOI] Khong sao chep duoc cau hinh.
) else (
  echo Da sao chep cau hinh vao Desktop app.
  echo File chua khoa bi mat, khong gui cho nguoi khac.
)
pause

\
@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title BAU PIZZA - PUBLISH FIRST AUTO-UPDATE VERSION

echo ======================================================
echo   BAU PIZZA STUDIO - PUBLISH FIRST DESKTOP VERSION
echo ======================================================
echo.
echo This is a ONE-TIME setup for GitHub auto updates.
echo Repository: https://github.com/sunswagz/baupizzastudio
echo Version: 0.2.0
echo.
echo IMPORTANT:
echo - .env.local and all API secrets are excluded by .gitignore.
echo - Do NOT remove that protection.
echo - Existing app data in %%APPDATA%% is not modified.
echo.
pause

where git >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Git is not installed or not in PATH.
  pause
  exit /b 1
)
where npm >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js/npm is not installed or not in PATH.
  pause
  exit /b 1
)
if not exist package.json (
  echo [ERROR] package.json not found. Run this file in project root.
  pause
  exit /b 1
)

echo.
echo [1/6] Installing electron-updater and refreshing package-lock...
call npm install
if errorlevel 1 goto failed

echo.
echo [2/6] TypeScript check...
call npm run typecheck
if errorlevel 1 goto failed

echo.
echo [3/6] Next.js production build...
call npm run build
if errorlevel 1 goto failed

echo.
echo [4/6] Initializing Git and checking remote...
if not exist .git git init
if errorlevel 1 goto failed
git branch -M main
if errorlevel 1 goto failed

for /f "delims=" %%N in ('git config user.name') do set GIT_USER_NAME=%%N
if not defined GIT_USER_NAME git config user.name "Bau Pizza Studio"
for /f "delims=" %%E in ('git config user.email') do set GIT_USER_EMAIL=%%E
if not defined GIT_USER_EMAIL git config user.email "bau-pizza-studio@users.noreply.github.com"

git remote get-url origin >nul 2>nul
if errorlevel 1 (
  git remote add origin https://github.com/sunswagz/baupizzastudio.git
  if errorlevel 1 goto failed
) else (
  for /f "delims=" %%R in ('git remote get-url origin') do set CURRENT_REMOTE=%%R
  echo Existing origin: %CURRENT_REMOTE%
  echo Please verify it is https://github.com/sunswagz/baupizzastudio.git
  if /I not "%CURRENT_REMOTE%"=="https://github.com/sunswagz/baupizzastudio.git" (
    echo [STOP] origin points to another repository. Nothing was pushed.
    pause
    exit /b 1
  )
)

echo.
echo [5/6] Ensuring local secrets are ignored...
git check-ignore .env.local >nul 2>nul
if errorlevel 1 (
  echo [STOP] .env.local is not ignored. Review .gitignore before publishing.
  pause
  exit /b 1
)

echo.
echo [6/6] Committing and pushing source plus release tag v0.2.0...
git add -A
if errorlevel 1 goto failed
git status --short
echo.
echo Review the file list above. If it shows .env.local, API keys, tokens, or credentials,
echo press Ctrl+C now. They must never be uploaded to this PUBLIC repository.
echo.
pause

git commit -m "Prepare Bầu Pizza Studio 0.2.0 with automatic updates"
if errorlevel 1 (
  echo Commit may already exist or Git identity is not configured.
  echo Configure Git user.name and user.email, then run this file again.
  pause
  exit /b 1
)

git push -u origin main
if errorlevel 1 goto failed

git tag v0.2.0
if errorlevel 1 (
  echo Tag v0.2.0 may already exist. Check tags before continuing.
  pause
  exit /b 1
)
git push origin v0.2.0
if errorlevel 1 goto failed

echo.
echo ======================================================
echo SOURCE PUSHED. GitHub Actions will now build the installer.
echo Open: https://github.com/sunswagz/baupizzastudio/actions
echo ======================================================
echo.
pause
exit /b 0

:failed
echo.
echo [FAILED] A command failed. Read the error above; no later steps were run.
pause
exit /b 1

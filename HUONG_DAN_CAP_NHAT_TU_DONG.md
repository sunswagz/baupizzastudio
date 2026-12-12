# Bầu Pizza Studio — GitHub Auto Update

## Architecture
- Windows installer: NSIS.
- Runtime updater: `electron-updater` 6.8.x (stable).
- Update source: public GitHub Releases `sunswagz/baupizzastudio`.
- The packaged app checks 12 seconds after startup and every 6 hours.
- Available releases are downloaded in the background. Once ready, the app asks whether to restart and install now or later.
- The app's local `.env.local` lives in `%APPDATA%\\BauPizzaAutoContentStudio\\.env.local`, outside the install directory.
- Closing the main window hides it to System Tray; choosing Quit terminates the app.

## One-time bootstrap
1. Overlay this patch into the existing source project.
2. Review `.gitignore` and ensure `.env.local` is excluded.
3. Run `PUBLISH_FIRST_VERSION.bat` once from the project root.
4. Sign in to GitHub if Git asks; configure `git user.name` and `git user.email` if needed.
5. GitHub Actions builds and publishes the first `v0.2.0` Windows release.
6. Download and install the v0.2.0 installer once. This is the baseline that contains the updater.

## Every future release
1. Update the application source.
2. Increase `version` in `package.json`, e.g. `0.2.0` to `0.2.1`.
3. Commit and push to `main`.
4. Create and push a matching tag, e.g. `git tag v0.2.1` then `git push origin v0.2.1`.
5. GitHub Actions builds the NSIS installer and publishes a GitHub Release. Installed apps detect it automatically.

## Security
Never commit `.env.local`, `.env`, OpenAI keys, Supabase service keys, Meta Page Access Tokens, App Secrets, or `CRON_SECRET`. `.gitignore` excludes local env files. Review the staged file list before the first push.

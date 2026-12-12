const { app, BrowserWindow, Tray, Menu, nativeImage, dialog, shell } = require('electron');
const { autoUpdater } = require('electron-updater');
const { spawn, execFile } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');

const APP_URL = 'http://127.0.0.1:3000';
const isDev = !app.isPackaged;
let mainWindow = null;
let tray = null;
let serverProcess = null;
let schedulerProcess = null;
let quitting = false;
let serverStarted = false;
let updateCheckTimer = null;
let updateDialogOpen = false;

app.setName('BauPizzaAutoContentStudio');
app.setPath('userData', path.join(app.getPath('appData'), 'BauPizzaAutoContentStudio'));

function parseEnvFile(filePath) {
  const result = {};
  const raw = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const match = trimmed.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match) continue;
    let value = match[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    result[match[1]] = value.replace(/\\n/g, '\n');
  }
  return result;
}

function envTemplate() {
  return `# Bau Pizza Auto Content Studio - cấu hình riêng trên máy này\n# Dán giá trị thật vào sau dấu =, không chia sẻ file này.\nNEXT_PUBLIC_SUPABASE_URL=\nSUPABASE_SERVICE_ROLE_KEY=\nOPENAI_API_KEY=\nOPENAI_MODEL=gpt-6.2-sol\nMETA_GRAPH_VERSION=v27.0\nMETA_PAGE_ID=\nMETA_PAGE_ACCESS_TOKEN=\nCRON_SECRET=\nAUTO_PUBLISH=false\nBRAND_FACTS={}\n`;
}

function loadAppConfig() {
  const configPath = path.join(app.getPath('userData'), '.env.local');
  if (!fs.existsSync(configPath)) {
    if (isDev) {
      const projectEnv = path.join(app.getAppPath(), '.env.local');
      if (fs.existsSync(projectEnv)) fs.copyFileSync(projectEnv, configPath);
    }
    if (!fs.existsSync(configPath)) fs.writeFileSync(configPath, envTemplate(), 'utf8');
  }
  process.env.BAU_CONFIG_PATH = configPath;
  const values = parseEnvFile(configPath);
  Object.assign(process.env, values);
  return { configPath, values };
}

function requiredConfigMissing(values) {
  const required = ['NEXT_PUBLIC_SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY','OPENAI_API_KEY','META_PAGE_ID','META_PAGE_ACCESS_TOKEN','CRON_SECRET'];
  return required.filter((key) => !values[key] || !values[key].trim() || values[key].startsWith('replace-'));
}

function runNodeScript(scriptPath, label) {
  const appPath = app.getAppPath();
  const fullPath = path.join(appPath, scriptPath);
  const child = spawn(process.execPath, [fullPath], {
    cwd: appPath,
    windowsHide: true,
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', NODE_ENV: 'production' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.on('data', (data) => console.log(`[${label}] ${data.toString().trimEnd()}`));
  child.stderr.on('data', (data) => console.error(`[${label}] ${data.toString().trimEnd()}`));
  child.on('exit', (code) => console.log(`[${label}] stopped (${code})`));
  return child;
}

function waitForServer(timeoutMs = 90000) {
  const startedAt = Date.now();
  return new Promise((resolve, reject) => {
    const check = () => {
      const req = http.get(APP_URL, (res) => { res.resume(); resolve(); });
      req.on('error', () => {
        if (Date.now() - startedAt > timeoutMs) return reject(new Error('Máy chủ Next.js khởi động quá lâu.'));
        setTimeout(check, 700);
      });
      req.setTimeout(1500, () => req.destroy());
    };
    check();
  });
}

function killChild(child) {
  if (!child || child.killed) return;
  if (process.platform === 'win32' && child.pid) {
    execFile('taskkill', ['/pid', String(child.pid), '/t', '/f'], () => {});
  } else child.kill('SIGTERM');
}

function showWindow() {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function createTray() {
  const iconPath = path.join(app.getAppPath(), 'build-resources', 'tray.png');
  const icon = fs.existsSync(iconPath) ? nativeImage.createFromPath(iconPath) : nativeImage.createEmpty();
  tray = new Tray(icon);
  tray.setToolTip('Bầu Pizza - Auto Content Studio');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Mở Bầu Pizza Studio', click: showWindow },
    { label: 'Mở thư mục cấu hình', click: () => shell.openPath(app.getPath('userData')) },
    { label: `Phiên bản ${app.getVersion()}`, enabled: false },
    { label: 'Kiểm tra cập nhật', click: checkForUpdatesManually },
    { type: 'separator' },
    { label: 'Thoát hoàn toàn', click: () => app.quit() },
  ]));
  tray.on('double-click', showWindow);
}


function configureAutoUpdates() {
  if (!app.isPackaged) return;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.allowPrerelease = false;
  autoUpdater.logger = {
    info: (...args) => console.log('[Updater]', ...args),
    warn: (...args) => console.warn('[Updater]', ...args),
    error: (...args) => console.error('[Updater]', ...args),
  };
  autoUpdater.on('checking-for-update', () => console.log('[Updater] Đang kiểm tra phiên bản mới...'));
  autoUpdater.on('update-available', (info) => {
    console.log(`[Updater] Có phiên bản mới ${info.version}, đang tải nền...`);
    if (tray) tray.setToolTip(`Bầu Pizza Studio - Đang tải bản ${info.version}`);
  });
  autoUpdater.on('update-not-available', (info) => console.log(`[Updater] Đang dùng phiên bản mới nhất (${info.version || app.getVersion()}).`));
  autoUpdater.on('download-progress', (progress) => {
    console.log(`[Updater] Tải ${Math.round(progress.percent)}%`);
    if (tray) tray.setToolTip(`Bầu Pizza Studio - Đang tải cập nhật ${Math.round(progress.percent)}%`);
  });
  autoUpdater.on('update-downloaded', async (info) => {
    if (tray) tray.setToolTip(`Bầu Pizza Studio - Có bản ${info.version} sẵn sàng`);
    if (updateDialogOpen || quitting) return;
    updateDialogOpen = true;
    try {
      const { response } = await dialog.showMessageBox(mainWindow || undefined, {
        type: 'info',
        title: 'Đã tải bản cập nhật',
        message: `Bầu Pizza Auto Content Studio ${info.version} đã sẵn sàng.`,
        detail: 'Bạn có thể cài đặt và khởi động lại ngay, hoặc để sau. Cấu hình trên máy và dữ liệu Supabase được giữ nguyên.',
        buttons: ['Cập nhật và khởi động lại', 'Để sau'],
        defaultId: 0,
        cancelId: 1,
      });
      if (response === 0) {
        quitting = true;
        autoUpdater.quitAndInstall(false, true);
      }
    } finally {
      updateDialogOpen = false;
    }
  });
  autoUpdater.on('error', (error) => {
    console.error('[Updater] Không kiểm tra/tải được cập nhật:', error.message);
    if (tray) tray.setToolTip('Bầu Pizza Studio - Không kiểm tra được cập nhật');
  });
  const check = () => {
    if (!quitting) autoUpdater.checkForUpdates().catch((error) => console.error('[Updater] Check failed:', error.message));
  };
  setTimeout(check, 12000);
  updateCheckTimer = setInterval(check, 6 * 60 * 60 * 1000);
}

async function checkForUpdatesManually() {
  if (!app.isPackaged) {
    await dialog.showMessageBox({ type: 'info', message: 'Tự cập nhật chỉ hoạt động trong bản Desktop đã đóng gói.' });
    return;
  }
  try {
    const result = await autoUpdater.checkForUpdates();
    if (result && result.isUpdateAvailable) {
      await dialog.showMessageBox({ type: 'info', title: 'Đang tải cập nhật', message: `Đã tìm thấy phiên bản ${result.updateInfo.version}. Ứng dụng đang tải trong nền.` });
    } else {
      await dialog.showMessageBox({ type: 'info', title: 'Đã cập nhật', message: `Bạn đang dùng phiên bản mới nhất (${app.getVersion()}).` });
    }
  } catch (error) {
    await dialog.showMessageBox({ type: 'warning', title: 'Chưa kiểm tra được cập nhật', message: error.message || 'Không thể kết nối GitHub Releases.' });
  }
}

async function startApp() {
  const { configPath, values } = loadAppConfig();
  const missing = requiredConfigMissing(values);
  if (missing.length) {
    await dialog.showMessageBox({
      type: 'warning', title: 'Cần hoàn tất cấu hình',
      message: 'Ứng dụng chưa khởi động vì thiếu cấu hình API.',
      detail: `Thiếu: ${missing.join(', ')}\n\nHãy mở thư mục cấu hình, điền file .env.local rồi mở lại ứng dụng.\n\nĐường dẫn: ${configPath}`,
      buttons: ['Mở thư mục cấu hình', 'Thoát'], defaultId: 0,
    }).then(({ response }) => { if (response === 0) shell.openPath(app.getPath('userData')); });
    app.quit();
    return;
  }

  const appPath = app.getAppPath();
  const nextCli = path.join(appPath, 'node_modules', 'next', 'dist', 'bin', 'next');
  serverProcess = spawn(process.execPath, [nextCli, 'start', '-p', '3000', '-H', '127.0.0.1'], {
    cwd: appPath, windowsHide: true,
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  serverProcess.stdout.on('data', (d) => console.log(`[Next] ${d.toString().trimEnd()}`));
  serverProcess.stderr.on('data', (d) => console.error(`[Next] ${d.toString().trimEnd()}`));
  serverProcess.on('exit', (code) => {
    console.error(`[Next] server stopped (${code})`);
    if (!quitting && mainWindow) dialog.showErrorBox('Máy chủ đã dừng', 'Máy chủ nội bộ đã dừng. Hãy thoát và mở lại ứng dụng.');
  });

  try {
    await waitForServer();
    serverStarted = true;
    schedulerProcess = runNodeScript(path.join('scripts', 'local-scheduler.mjs'), 'Scheduler');
    mainWindow.loadURL(APP_URL);
  } catch (error) {
    await dialog.showMessageBox({ type: 'error', title: 'Không khởi động được', message: error.message, detail: 'Kiểm tra thư mục cài đặt và cấu hình .env.local.' });
    app.quit();
  }
}

app.whenReady().then(async () => {
  createTray();
  configureAutoUpdates();
  mainWindow = new BrowserWindow({
    width: 1440, height: 920, minWidth: 1050, minHeight: 700,
    title: 'Bầu Pizza - Auto Content Studio',
    autoHideMenuBar: true,
    backgroundColor: '#f7f8fa',
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  mainWindow.on('close', (event) => {
    if (!quitting) { event.preventDefault(); mainWindow.hide(); }
  });
  mainWindow.on('closed', () => { mainWindow = null; });
  await startApp();
});

app.on('before-quit', () => {
  quitting = true;
  if (updateCheckTimer) clearInterval(updateCheckTimer);
  killChild(schedulerProcess);
  killChild(serverProcess);
});
app.on('window-all-closed', () => { /* keep tray resident until explicit Quit */ });
app.on('activate', showWindow);

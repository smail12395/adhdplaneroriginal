const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const logPath = path.join(app.getPath('userData'), 'startup-error.log');
const rendererLog = path.join(app.getPath('userData'), 'renderer.log');

function logErr(err) {
  try { fs.appendFileSync(logPath, new Date().toISOString() + ' ' + (err && err.stack ? err.stack : String(err)) + '\n'); } catch {}
}
function logRenderer(entry) {
  try { fs.appendFileSync(rendererLog, new Date().toISOString() + ' ' + entry.level + ': ' + entry.message + (entry.data ? ' ' + entry.data : '') + '\n'); } catch {}
}

process.on('uncaughtException', (err) => logErr(err));
process.on('unhandledRejection', (err) => logErr(err));

const { openDatabase } = require('./database/connection');
const { registerAuthHandlers } = require('./ipc/authHandlers');
const { registerTaskHandlers } = require('./ipc/taskHandlers');
const { registerEntityHandlers } = require('./ipc/entityHandlers');
const { registerSyncHandlers, registerUserHandlers } = require('./ipc/syncHandlers');

ipcMain.on('diag:log', (_e, entry) => logRenderer(entry));

let mainWindow = null;

async function init() {
  await openDatabase();
  registerAuthHandlers();
  registerTaskHandlers();
  registerSyncHandlers();
  registerUserHandlers();
  registerEntityHandlers();
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200, height: 800,
    icon: app.isPackaged ? path.join(process.resourcesPath, 'icon.ico') : path.join(__dirname, '../../build/icon.ico'),
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true, preload: path.join(__dirname, '../preload/index.js') }
  });
  if (process.env.VITE_DEV_SERVER_URL) mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  else mainWindow.loadFile(path.join(__dirname, '../../renderer/dist/index.html'));

  mainWindow.webContents.on('did-fail-load', (_e, code, desc) => logErr(new Error(`did-fail-load ${code} ${desc}`)));
  mainWindow.webContents.on('render-process-gone', (_e, details) => logErr(new Error('render-process-gone ' + JSON.stringify(details))));
  mainWindow.webContents.on('console-message', (_e, level, message) => logRenderer({ level, message, data: '' }));
  if (process.env.VITE_DEV_SERVER_URL) mainWindow.webContents.openDevTools();
}

app.whenReady().then(async () => {
  try {
    await init();
    createWindow();
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  } catch (err) {
    logErr(err);
    dialog.showErrorBox('ADHD Planner failed to start', String(err && err.message ? err.message : err));
    app.quit();
  }
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

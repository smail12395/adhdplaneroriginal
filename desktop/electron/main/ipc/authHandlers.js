const { ipcMain } = require('electron');

function registerAuthHandlers() {
  ipcMain.handle('auth:google-login', async () => {
    const { startGoogleOAuth } = require('../auth/googleOAuth');
    const { setCurrentUser } = require('../auth/sessionManager');
    const { initializeFromCloud } = require('../auth/bootstrap');

    const result = await startGoogleOAuth();
    if (result?.ok) {
      setCurrentUser(result.user || null);
      if (!result.bootstrap || result.bootstrap.status === 'not-attempted') {
        try {
          result.bootstrap = await initializeFromCloud();
        } catch (error) {
          result.bootstrap = { status: 'failed', error: error.message };
        }
      }
    }
    return result;
  });

  ipcMain.handle('auth:restore', async () => {
    const { restoreSession, setCurrentUser } = require('../auth/sessionManager');
    const { initializeFromCloud } = require('../auth/bootstrap');

    const result = await restoreSession();
    if (result.user) setCurrentUser(result.user);
    if (result.authenticated) {
      try {
        result.bootstrap = await initializeFromCloud();
      } catch (error) {
        result.bootstrap = { status: 'failed', error: error.message };
      }
    }
    return result;
  });

  ipcMain.handle('auth:current', async () => {
    const { getCurrentSessionInfo } = require('../auth/sessionManager');
    return getCurrentSessionInfo();
  });

  ipcMain.handle('auth:retry-import', async (_event, force = false) => {
    const { initializeFromCloud } = require('../auth/bootstrap');
    return initializeFromCloud({ force: Boolean(force) });
  });

  ipcMain.handle('auth:sync', async () => {
    const { runSync } = require('../sync/syncEngine');
    return runSync();
  });

  ipcMain.handle('auth:logout', async () => {
    const { logout } = require('../auth/sessionManager');
    return logout();
  });
}

module.exports = { registerAuthHandlers };
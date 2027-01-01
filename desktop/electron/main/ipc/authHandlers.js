const { ipcMain } = require('electron');

function registerAuthHandlers() {
  ipcMain.handle('auth:google-login', async () => {
    const { startGoogleOAuth } = require('../auth/googleOAuth');
    return startGoogleOAuth();
  });

  ipcMain.handle('auth:register', async (_event, credentials) => {
    const { registerWithCredentials } = require('../auth/credentialsAuth');
    try {
      return await registerWithCredentials(credentials || {});
    } catch (error) {
      return { ok: false, error: error.message, status: error.status };
    }
  });

  ipcMain.handle('auth:login', async (_event, credentials) => {
    const { loginWithCredentials } = require('../auth/credentialsAuth');
    try {
      return await loginWithCredentials(credentials || {});
    } catch (error) {
      return { ok: false, error: error.message, status: error.status };
    }
  });

  ipcMain.handle('auth:restore', async () => {
    const { restoreSession, setCurrentUser } = require('../auth/sessionManager');
    const { initializeFromCloud } = require('../auth/bootstrap');

    const result = await restoreSession();
    if (result.authenticated) {
      setCurrentUser(result.user);
      try {
        result.bootstrap = await initializeFromCloud();
      } catch (error) {
        result.bootstrap = { status: 'failed', error: error.message };
        if (error.statusCode === 401) {
          const { getRefreshToken } = require('../security/credentialStore');
          const stillAvailable = await getRefreshToken();
          if (!stillAvailable) {
            result.authenticated = false;
            result.revoked = true;
            result.user = null;
            result.reason = 'session-revoked';
            setCurrentUser(null);
          }
        }
      }
    } else if (result.offline && result.user) {
      setCurrentUser(result.user);
    } else {
      setCurrentUser(null);
    }
    return result;
  });

  ipcMain.handle('auth:current', async () => {
    const { getCurrentSessionInfo } = require('../auth/sessionManager');
    return getCurrentSessionInfo();
  });

  ipcMain.handle('auth:retry-import', async (_event, force = false) => {
    const { initializeFromCloud } = require('../auth/bootstrap');
    const { refreshSession } = require('../auth/sessionManager');
    try {
      return await initializeFromCloud({ force: Boolean(force) });
    } catch (error) {
      if (error.statusCode === 401) {
        const refreshed = await refreshSession();
        if (!refreshed.ok) throw error;
        return await initializeFromCloud({ force: Boolean(force) });
      }
      throw error;
    }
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
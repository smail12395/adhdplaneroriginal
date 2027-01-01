const { ipcMain } = require('electron');
const { getDb } = require('../database/connection');
const { getActiveUserId } = require('../security/credentialStore');
const { accountRepository } = require('../database/repositories/accountRepository');
const { runSync } = require('../sync/syncEngine');

function registerSyncHandlers() {
  ipcMain.handle('sync:status', async () => {
    const userId = await getActiveUserId();
    if (!userId) return { pending: 0, lastSync: null, state: 'signed-out', userId: null };

    const pending = getDb().prepare(`SELECT COUNT(*) AS c FROM sync_outbox
        WHERE user_id=? AND status IN ('pending','in_progress','failed')`).get(userId).c;
    const last = getDb().prepare("SELECT value FROM sync_state WHERE key=?").get(`lastSync:${userId}`);

    return {
      pending,
      lastSync: last ? last.value : null,
      state: pending > 0 ? 'pending' : 'idle',
      userId
    };
  });

  ipcMain.handle('sync:trigger', async () => runSync());
}

function registerUserHandlers() {
  ipcMain.handle('profile:get', async () => {
    const userId = await getActiveUserId();
    return userId ? accountRepository.getLocalUser(userId) : null;
  });

  ipcMain.handle('profile:update', async (_event, patch) => {
    const userId = await getActiveUserId();
    if (!userId) throw new Error('Not signed in');
    const current = accountRepository.getLocalUser(userId);
    if (!current) throw new Error('No local profile');
    const merged = {
      ...current,
      ...patch,
      preferences: { ...(current.preferences || {}), ...(patch.preferences || {}) }
    };
    accountRepository.saveLocalUser(merged, {
      initialized: current.initialized,
      importedAt: current.importedAt,
      lastSyncAt: current.lastSyncAt
    });
    return accountRepository.getLocalUser(userId);
  });
}

module.exports = { registerSyncHandlers, registerUserHandlers };
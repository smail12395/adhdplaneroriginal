const { ipcMain } = require('electron');
const { getDb } = require('../database/connection');
const { getActiveUserId } = require('../security/credentialStore');
const { accountRepository } = require('../database/repositories/accountRepository');
const { runSync } = require('../sync/syncEngine');
const { enqueue } = require('./taskHandlers');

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

  ipcMain.handle('profile:detect-timezone', async (_event, detected) => {
    const userId = await getActiveUserId();
    const current = userId && accountRepository.getLocalUser(userId);
    if (!current || current.timeZoneMode !== 'automatic' || current.timeZone === detected) return current;
    try { new Intl.DateTimeFormat('en', { timeZone: detected }).format(); } catch { return current; }
    return getDb().transaction(() => {
      accountRepository.saveLocalUser({ ...current, timeZone: detected }, {
        initialized: current.initialized, importedAt: current.importedAt, lastSyncAt: current.lastSyncAt
      });
      enqueue(userId, 'profile', userId, 'update', { detectedTimeZone: detected });
      return accountRepository.getLocalUser(userId);
    })();
  });
  ipcMain.handle('profile:update', async (_event, patch) => {
    const userId = await getActiveUserId();
    if (!userId) throw new Error('Not signed in');
    const current = accountRepository.getLocalUser(userId);
    if (!current) throw new Error('No local profile');
    const allowed = ['name', 'avatar', 'timeZone', 'timeZoneMode', 'locale', 'timeFormat', 'preferences'];
    const changes = Object.fromEntries(allowed.filter(key => patch[key] !== undefined).map(key => [key, patch[key]]));
    const merged = { ...current, ...changes,
      preferences: { ...(current.preferences || {}), ...(changes.preferences || {}) } };
    return getDb().transaction(() => {
      accountRepository.saveLocalUser(merged, {
        initialized: current.initialized,
        importedAt: current.importedAt,
        lastSyncAt: current.lastSyncAt
      });
      enqueue(userId, 'profile', userId, 'update', changes);
      return accountRepository.getLocalUser(userId);
    })();
  });
}

module.exports = { registerSyncHandlers, registerUserHandlers };
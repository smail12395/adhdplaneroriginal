// Windows DPAPI-backed secure credential storage via keytar + OS credential vault.
// Stores the random SQLite encryption key and refresh token in the OS credential store.
const keytar = require('keytar');
const crypto = require('crypto');

const SERVICE = 'ADHD Planner';
const DB_KEY_ACCOUNT = 'db-encryption-key';
const REFRESH_TOKEN_ACCOUNT = 'refresh-token';
const ACTIVE_USER_ACCOUNT = 'active-user';

async function getOrCreateDatabaseKey() {
  // keytar stores as string; we store hex.
  // Synchronous-ish: keytar is async. Provide async API.
  return null;
}

async function getDatabaseKey() {
  let hex = await keytar.getPassword(SERVICE, DB_KEY_ACCOUNT);
  if (!hex) {
    const buf = crypto.randomBytes(32);
    hex = buf.toString('hex');
    await keytar.setPassword(SERVICE, DB_KEY_ACCOUNT, hex);
  }
  return Buffer.from(hex, 'hex');
}

async function saveRefreshToken(token) {
  await keytar.setPassword(SERVICE, REFRESH_TOKEN_ACCOUNT, token);
}

async function getRefreshToken() {
  return keytar.getPassword(SERVICE, REFRESH_TOKEN_ACCOUNT);
}

async function deleteRefreshToken() {
  return keytar.deletePassword(SERVICE, REFRESH_TOKEN_ACCOUNT);
}

async function saveActiveUserId(userId) {
  if (!userId) return keytar.deletePassword(SERVICE, ACTIVE_USER_ACCOUNT);
  return keytar.setPassword(SERVICE, ACTIVE_USER_ACCOUNT, String(userId));
}

async function getActiveUserId() {
  return keytar.getPassword(SERVICE, ACTIVE_USER_ACCOUNT);
}

async function clearActiveUserId() {
  return keytar.deletePassword(SERVICE, ACTIVE_USER_ACCOUNT);
}

module.exports = {
  getDatabaseKey,
  saveRefreshToken,
  getRefreshToken,
  deleteRefreshToken,
  saveActiveUserId,
  getActiveUserId,
  clearActiveUserId
};

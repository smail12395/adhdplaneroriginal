const { getAccessToken } = require('./tokenStore');
const { refreshSession } = require('./sessionManager');
const { getApiBaseUrl } = require('../config');
const { getActiveUserId } = require('../security/credentialStore');
const { accountRepository } = require('../database/repositories/accountRepository');

async function fetchCloudBootstrap() {
  let token = getAccessToken();
  if (!token) {
    const error = new Error('No access token available');
    error.statusCode = 401;
    throw error;
  }

  let response = await fetch(`${getApiBaseUrl()}/api/v1/sync/bootstrap`, {
    headers: {
      Authorization: `Bearer ${token}`,
      'X-Client-Type': 'native'
    }
  });

  if (response.status === 401) {
    const refreshed = await refreshSession();
    if (!refreshed.ok) {
      const error = new Error('Cloud bootstrap failed (session refresh required)');
      error.statusCode = 401;
      throw error;
    }
    token = getAccessToken();
    response = await fetch(`${getApiBaseUrl()}/api/v1/sync/bootstrap`, {
      headers: {
        Authorization: `Bearer ${token}`,
        'X-Client-Type': 'native'
      }
    });
  }

  if (!response.ok) {
    const error = new Error(`Cloud bootstrap failed (${response.status})`);
    error.statusCode = response.status;
    throw error;
  }
  return response.json();
}

/**
 * Pull the authenticated user's cloud profile and data into the local
 * encrypted database exactly once per account (or on explicit recovery).
 *
 * - Existing cloud users are matched by the authenticated identity; no user
 *   is created locally and no duplicate tasks/users are made (upserts).
 * - An existing account with zero tasks still initializes defaults/profile.
 * - Local-only tasks are preserved; cloud tombstones remove deleted records.
 */
async function initializeFromCloud({ force = false } = {}) {
  const userId = await getActiveUserId();
  if (!userId) {
    const error = new Error('No active local account');
    error.statusCode = 401;
    throw error;
  }

  const existing = accountRepository.getLocalUser(userId);
  if (existing?.initialized && !force) {
    return { status: 'already-initialized', user: existing };
  }

  const payload = await fetchCloudBootstrap();
  const data = payload.data || payload;
  const cloudUserId = String(data.user?._id || data.user?.id || '');
  if (cloudUserId && cloudUserId !== String(userId)) {
    const error = new Error('Authenticated account does not match the local account');
    error.statusCode = 409;
    throw error;
  }

  const tasks = Array.isArray(data.tasks) ? data.tasks : [];
  const focusSessions = Array.isArray(data.focusSessions) ? data.focusSessions : [];
  const deleted = Array.isArray(data.deleted) ? data.deleted : [];
  const categories = Array.isArray(data.categories) ? data.categories : [];

  const result = accountRepository.initializeWithSnapshot({
    userId,
    profile: data.user,
    tasks,
    categories,
    focusSessions,
    deleted,
    cursor: data.cursor
  });

  return {
    status: 'imported',
    userId,
    taskCount: result.taskCount,
    focusCount: focusSessions.length,
    deletedCount: deleted.length,
    cursor: data.cursor
  };
}

module.exports = { initializeFromCloud, fetchCloudBootstrap };
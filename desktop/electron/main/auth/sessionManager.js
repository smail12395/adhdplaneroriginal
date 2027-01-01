const {
  getRefreshToken,
  saveRefreshToken,
  deleteRefreshToken,
  getActiveUserId,
  saveActiveUserId,
  clearActiveUserId
} = require('../security/credentialStore');
const { setAccessToken, getAccessToken } = require('./tokenStore');
const { getApiBaseUrl } = require('../config');
const { accountRepository } = require('../database/repositories/accountRepository');

const REFRESH_TIMEOUT_MS = 10000;

let currentUser = null;
let refreshInFlight = null;

function setCurrentUser(user) {
  currentUser = user || null;
}

function getCurrentUser() {
  return currentUser;
}

async function getLocalUser() {
  const userId = await getActiveUserId();
  if (!userId) return null;
  return accountRepository.getLocalUser(userId);
}

async function clearStoredSession() {
  await deleteRefreshToken();
  await clearActiveUserId();
  setAccessToken(null);
  setCurrentUser(null);
}

async function refreshSession() {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    const refreshToken = await getRefreshToken();
    if (!refreshToken) return { ok: false, reason: 'no-refresh-token' };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REFRESH_TIMEOUT_MS);

    let response;
    try {
      response = await fetch(`${getApiBaseUrl()}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Client-Type': 'native'
        },
        body: JSON.stringify({ refreshToken }),
        signal: controller.signal
      });
    } catch (error) {
      if (error && error.name === 'AbortError') {
        return { ok: false, offline: true, reason: 'refresh-timeout' };
      }
      return { ok: false, offline: true, reason: 'refresh-network' };
    } finally {
      clearTimeout(timer);
    }

    if (response.ok) {
      let body;
      try {
        body = await response.json();
      } catch {
        return { ok: false, status: 502, reason: 'refresh-invalid' };
      }
      const data = body.data || body;
      if (!data.accessToken) {
        return { ok: false, status: 502, reason: 'refresh-invalid' };
      }
      if (data.refreshToken) {
        try {
          await saveRefreshToken(data.refreshToken);
        } catch (error) {
          return {
            ok: false,
            status: 500,
            reason: 'refresh-storage-failed',
            rotated: true
          };
        }
      }
      if (data.user?._id || data.user?.id) {
        await saveActiveUserId(data.user._id || data.user.id);
      }
      setAccessToken(data.accessToken);
      setCurrentUser(data.user || null);
      return { ok: true, data };
    }

    if (response.status === 401 || response.status === 403) {
      await clearStoredSession();
      return { ok: false, revoked: true, status: response.status };
    }

    if (response.status >= 500 || response.status === 429) {
      return { ok: false, offline: true, status: response.status, reason: 'refresh-unavailable' };
    }

    return { ok: false, status: response.status, reason: 'refresh-failed' };
  })().finally(() => {
    refreshInFlight = null;
  });

  return refreshInFlight;
}

async function restoreSession() {
  const local = await getLocalUser();
  const refreshToken = await getRefreshToken();

  if (!refreshToken) {
    return {
      authenticated: false,
      offline: false,
      revoked: false,
      user: null,
      localUser: local,
      reason: 'no-session'
    };
  }

  const result = await refreshSession();
  if (result.ok) {
    return {
      authenticated: true,
      offline: false,
      revoked: false,
      user: result.data.user,
      localUser: local,
      reason: 'restored'
    };
  }

  if (result.revoked) {
    return {
      authenticated: false,
      offline: false,
      revoked: true,
      user: null,
      localUser: local,
      reason: 'session-revoked'
    };
  }

  if (result.offline) {
    return {
      authenticated: false,
      offline: true,
      revoked: false,
      user: local,
      localUser: local,
      reason: result.reason || 'offline'
    };
  }

  return {
    authenticated: false,
    offline: false,
    revoked: false,
    user: null,
    localUser: local,
    reason: result.reason || 'refresh-unavailable'
  };
}

async function logout() {
  const refreshToken = await getRefreshToken();
  if (refreshToken) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      await fetch(`${getApiBaseUrl()}/api/v1/auth/logout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Client-Type': 'native'
        },
        body: JSON.stringify({ refreshToken }),
        signal: controller.signal
      });
    } catch {
      // Local logout still completes when the backend is unreachable.
    } finally {
      clearTimeout(timer);
    }
  }

  await clearStoredSession();
  // Local data is intentionally retained; the next sign-in reinitializes or
  // syncs the same account without deleting anything.
  return { ok: true };
}

async function getCurrentSessionInfo() {
  const [local, refreshToken] = await Promise.all([getLocalUser(), getRefreshToken()]);
  return {
    user: local,
    authenticated: Boolean(getAccessToken()),
    offline: !getAccessToken(),
    hasRefreshToken: Boolean(refreshToken)
  };
}

module.exports = {
  restoreSession,
  logout,
  setCurrentUser,
  getCurrentUser,
  getLocalUser,
  refreshSession,
  clearStoredSession,
  getCurrentSessionInfo
};
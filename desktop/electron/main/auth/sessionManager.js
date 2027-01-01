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

let currentUser = null;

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

async function refreshSession() {
  const refreshToken = await getRefreshToken();
  if (!refreshToken) return { ok: false, reason: 'no-refresh-token' };

  let response;
  try {
    response = await fetch(`${getApiBaseUrl()}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Client-Type': 'native'
      },
      body: JSON.stringify({ refreshToken })
    });
  } catch {
    return { ok: false, offline: true, reason: 'network' };
  }

  if (response.ok) {
    try {
      const body = await response.json();
      const data = body.data || body;
      if (!data.accessToken) {
        return { ok: false, status: 502, reason: 'refresh-invalid' };
      }
      if (data.refreshToken) await saveRefreshToken(data.refreshToken);
      if (data.user?._id || data.user?.id) {
        await saveActiveUserId(data.user._id || data.user.id);
      }
      setAccessToken(data.accessToken);
      setCurrentUser(data.user || null);
      return { ok: true, data };
    } catch {
      return { ok: false, status: 502, reason: 'refresh-invalid' };
    }
  }

  if (response.status === 401 || response.status === 403) {
    await deleteRefreshToken();
    await clearActiveUserId();
    setAccessToken(null);
    setCurrentUser(null);
    return { ok: false, revoked: true, status: response.status };
  }

  return { ok: false, status: response.status, reason: 'refresh-failed' };
}

async function restoreSession() {
  const local = await getLocalUser();
  const refreshToken = await getRefreshToken();

  if (!refreshToken) {
    return {
      authenticated: false,
      offline: Boolean(local),
      user: local,
      reason: 'no-session'
    };
  }

  const result = await refreshSession();
  if (result.ok) {
    return { authenticated: true, user: result.data.user, offline: false };
  }
  if (result.revoked) {
    return {
      authenticated: false,
      revoked: true,
      offline: Boolean(local),
      user: local,
      reason: 'session-revoked'
    };
  }

  return {
    authenticated: false,
    offline: Boolean(local),
    user: local,
    reason: result.offline ? 'offline' : 'refresh-unavailable'
  };
}

async function logout() {
  const refreshToken = await getRefreshToken();
  if (refreshToken) {
    try {
      await fetch(`${getApiBaseUrl()}/api/v1/auth/logout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Client-Type': 'native'
        },
        body: JSON.stringify({ refreshToken })
      });
    } catch {
      // Local logout still completes when the backend is unreachable.
    }
  }

  await deleteRefreshToken();
  await clearActiveUserId();
  setAccessToken(null);
  setCurrentUser(null);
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
  getCurrentSessionInfo
};
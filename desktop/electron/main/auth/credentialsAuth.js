const { getApiBaseUrl } = require('../config');
const {
  saveRefreshToken,
  getRefreshToken,
  getActiveUserId,
  saveActiveUserId
} = require('../security/credentialStore');
const { setAccessToken } = require('./tokenStore');
const { setCurrentUser } = require('./sessionManager');
const { initializeFromCloud } = require('./bootstrap');

const AUTH_TIMEOUT_MS = 15000;

async function postAuth(path, payload) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AUTH_TIMEOUT_MS);

  let response;
  try {
    response = await fetch(`${getApiBaseUrl()}/api/v1${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Client-Type': 'native'
      },
      body: JSON.stringify(payload),
      signal: controller.signal
    });
  } catch (requestError) {
    if (requestError && requestError.name === 'AbortError') {
      const error = new Error('The sign-in request timed out. Check your connection and try again.');
      error.status = 0;
      throw error;
    }
    const error = new Error('Could not reach the sign-in server. Check your connection and try again.');
    error.status = 0;
    throw error;
  } finally {
    clearTimeout(timer);
  }

  let body = {};
  try {
    body = await response.json();
  } catch {
    body = {};
  }

  if (!response.ok) {
    const error = new Error(
      body.error || `Request failed (${response.status})`
    );
    error.status = response.status;
    error.details = body.details;
    throw error;
  }

  const data = body.data || body;
  if (!data || !data.user || !data.accessToken || !data.refreshToken) {
    const error = new Error('The server returned an incomplete sign-in response.');
    error.status = 502;
    throw error;
  }
  return data;
}

async function revokeRefreshToken(token) {
  if (!token) return;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    await fetch(`${getApiBaseUrl()}/api/v1/auth/logout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Client-Type': 'native'
      },
      body: JSON.stringify({ refreshToken: token }),
      signal: controller.signal
    });
  } catch {
    // The device is switching accounts; local credentials are replaced below.
  } finally {
    clearTimeout(timer);
  }
}

async function persistSession(data) {
  const currentUserId = await getActiveUserId();
  const currentRefresh = await getRefreshToken();
  const nextUserId = String(data.user._id || data.user.id);
  const switching = !currentUserId || String(currentUserId) !== nextUserId;

  await saveRefreshToken(data.refreshToken);
  await saveActiveUserId(nextUserId);
  setAccessToken(data.accessToken);
  setCurrentUser(data.user);

  if (currentRefresh && currentRefresh !== data.refreshToken) {
    await revokeRefreshToken(currentRefresh);
  }

  let bootstrap = { status: 'pending' };
  try {
    bootstrap = await initializeFromCloud();
  } catch (error) {
    bootstrap = { status: 'failed', error: error.message };
  }

  return { ok: true, user: data.user, bootstrap };
}

async function registerWithCredentials({ name, email, password }) {
  const data = await postAuth('/auth/register', { name, email, password });
  return persistSession(data);
}

async function loginWithCredentials({ email, password }) {
  const data = await postAuth('/auth/login', { email, password });
  return persistSession(data);
}

module.exports = {
  postAuth,
  revokeRefreshToken,
  persistSession,
  registerWithCredentials,
  loginWithCredentials
};
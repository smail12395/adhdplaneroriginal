const http = require('http');
const crypto = require('crypto');
const { shell } = require('electron');
const { persistSession } = require('./credentialsAuth');
const { getApiBaseUrl } = require('../config');

const OAUTH_TIMEOUT_MS = 5 * 60 * 1000;

function startGoogleOAuth() {
  return new Promise((resolve) => {
    let settled = false;
    let server = null;
    let timer = null;

    function finish(result) {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      if (server) server.close();
      resolve(result);
    }

    async function exchangeHandoff(handoff) {
      const api = getApiBaseUrl();
      const response = await fetch(`${api}/api/v1/auth/google/desktop-token`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Client-Type': 'native'
        },
        body: JSON.stringify({ handoff })
      });

      const payload = await response.json().catch(() => ({}));
      const data = payload.data || payload;
      if (!response.ok || !data.accessToken || !data.refreshToken || !data.user) {
        finish({ ok: false, error: `Handoff exchange failed (${response.status})` });
        return;
      }

      const session = await persistSession(data);
      if (!session.ok) {
        finish({ ok: false, error: 'Could not save the Google sign-in session' });
        return;
      }
      finish({ ok: true, user: session.user, bootstrap: session.bootstrap });
    }

    server = http.createServer((req, res) => {
      let url;
      try {
        url = new URL(req.url, 'http://127.0.0.1');
      } catch {
        res.writeHead(400).end('Bad request');
        return;
      }

      if (req.method !== 'GET' || url.pathname !== '/callback') {
        res.writeHead(404).end('Not found');
        return;
      }

      const handoff = url.searchParams.get('handoff');
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('You may close this window.');

      if (!handoff) {
        finish({ ok: false, error: 'Missing handoff code' });
        return;
      }
      exchangeHandoff(handoff).catch((error) => finish({ ok: false, error: error.message }));
    });

    server.listen(0, '127.0.0.1', async () => {
      const port = server.address().port;
      const desktopCallback = `http://127.0.0.1:${port}/callback`;
      const state = crypto.randomBytes(32).toString('base64url');
      const codeVerifier = crypto.randomBytes(32).toString('base64url');

      timer = setTimeout(
        () => finish({ ok: false, error: 'Timed out waiting for the browser sign-in' }),
        OAUTH_TIMEOUT_MS
      );

      try {
        const response = await fetch(`${getApiBaseUrl()}/api/v1/auth/google/desktop-start`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Client-Type': 'native'
          },
          body: JSON.stringify({ state, codeVerifier, desktopCallback })
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || !payload.data?.authorizationUrl) {
          finish({
            ok: false,
            error: `Could not start Google sign-in (${response.status}). The backend desktop sign-in endpoint is unavailable.`
          });
          return;
        }

        shell.openExternal(payload.data.authorizationUrl, (error) => {
          if (error) finish({ ok: false, error: 'Could not open the system browser' });
        });
      } catch (error) {
        finish({ ok: false, error: error.message });
      }
    });
  });
}

module.exports = { startGoogleOAuth };
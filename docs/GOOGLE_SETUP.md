# Google Sign-In setup

The app uses one **Web application** OAuth 2.0 client with two server-side
redirect flows:

1. **Web frontend**
   `GET /api/v1/auth/google/start` → Google →
   `GET /api/v1/auth/google/callback` → `FRONTEND_URL/login?google=success`.
2. **Desktop**
   `POST /api/v1/auth/google/desktop-start` (PKCE) → Google →
   `GET /api/v1/auth/google/desktop-callback` → 302 to the desktop loopback
   with a one-time handoff → `POST /api/v1/auth/google/desktop-token`.

The desktop flow must not use the web callback: the web callback has no PKCE
verifier and cannot complete the desktop authorization code. The desktop
callback is resolved from the API host that receives `/desktop-start` (for
example h9b2 or gfiz), or from `GOOGLE_DESKTOP_REDIRECT_URI` when a custom
domain is used. That URI is stored with the flow and used for the token
exchange; do not substitute the web callback there.

1. Create or select a Google Cloud project.
2. Configure the OAuth consent screen.
3. Add the application's authorized domains.
4. Create OAuth 2.0 credentials of type **Web application**. Do not create a
   separate desktop client: the backend handles the code exchange, so the
   existing Web client is correct.
5. Add the exact production redirect URIs below to **Authorized redirect URIs**.
   Keep the existing web callback; do not remove it.
   - `https://adhdplaneroriginal-gfiz.vercel.app/api/v1/auth/google/callback`
     (web frontend)
   - `https://adhdplaneroriginal-h9b2.vercel.app/api/v1/auth/google/desktop-callback`
     (desktop when the desktop API base is h9b2)
   - `https://adhdplaneroriginal-gfiz.vercel.app/api/v1/auth/google/desktop-callback`
     (desktop when the desktop API base is gfiz)
   - `http://localhost:4000/api/v1/auth/google/callback` (local web fallback)
   - `http://localhost:4000/api/v1/auth/google/desktop-callback` (local desktop, if used)
   Add only the hosts your deployments actually use; the URIs must match
   exactly, including scheme, host, port, path, and no trailing slash.
6. Add `http://localhost:5173` and the production frontend origins to
   **Authorized JavaScript origins** if you use browser-based Google flows.
7. Copy the Client ID to `GOOGLE_CLIENT_ID` and the client secret to
   `GOOGLE_CLIENT_SECRET` in the deployment environment.
8. Set `GOOGLE_REDIRECT_URI` to the web callback (`.../google/callback`) for
   the web fallback. Optionally set `GOOGLE_DESKTOP_REDIRECT_URI` only when a
   custom domain must override the host-derived desktop callback.
9. Set `FRONTEND_URL`, `CLIENT_ORIGIN`, `JWT_ACCESS_SECRET`,
   `JWT_REFRESH_SECRET`, and `MONGODB_URI` as required by the deployment.
10. `VITE_GOOGLE_CLIENT_ID` is optional; the frontend can fetch the public
    Client ID from `GET /api/v1/auth/google/config`.
11. If Google reports `deleted_client`, create a new Web application OAuth
    client and replace `GOOGLE_CLIENT_ID`. A deleted Client ID cannot be
    restored.
12. If the browser reports that the origin is not allowed, add the exact
    frontend origin, including scheme and port, to Authorized JavaScript
    origins. If it reports `redirect_uri_mismatch`, the desktop callback URI
    is missing or does not match the host that received `/desktop-start`.
13. FedCM can be disabled by browser settings or extensions. The application
    displays a clear error and renders Google's official fallback button when
    the One Tap prompt is blocked.

Google Sign-In is not considered verified until a real browser login,
registration, and desktop sign-in succeed against a valid OAuth client.

Do not expose `GOOGLE_CLIENT_SECRET` to React. Gmail API is separate and
should only be enabled when Gmail functionality is required.
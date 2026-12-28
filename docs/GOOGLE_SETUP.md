# Google Sign-In setup

The current application uses Google Identity Services ID tokens. It does not
need a redirect URI or Gmail API access.

1. Create or select a Google Cloud project.
2. Configure the OAuth consent screen.
3. Add the application's authorized domains.
4. Create OAuth 2.0 credentials of type **Web application**.
5. Add `http://localhost:5173` to Authorized JavaScript origins.
6. Add production frontend origins as needed.
7. Add `http://localhost:4000/api/v1/auth/google/callback` to Authorized
   redirect URIs for the redirect fallback.
8. Copy the Client ID to `GOOGLE_CLIENT_ID` in `backend/.env`.
9. Set `GOOGLE_CLIENT_SECRET` in `backend/.env` for the redirect fallback.
10. `VITE_GOOGLE_CLIENT_ID` is optional; the frontend can fetch the public
   Client ID from `GET /api/v1/auth/google/config`.
11. Set `GOOGLE_REDIRECT_URI=http://localhost:4000/api/v1/auth/google/callback`
    in `backend/.env` for local development.
12. If Google reports `deleted_client`, create a new Web application OAuth
    client and replace `GOOGLE_CLIENT_ID`. A deleted Client ID cannot be
    restored.
13. If the browser reports that the origin is not allowed, add the exact
    frontend origin, including scheme and port, to Authorized JavaScript origins.
14. FedCM can be disabled by browser settings or extensions. The application
    displays a clear error and renders Google's official fallback button when
    the One Tap prompt is blocked.

Google Sign-In is not considered verified until a real browser login and
registration succeed against a valid OAuth client.

Do not expose `GOOGLE_CLIENT_SECRET` to React. Gmail API is separate and
should only be enabled when Gmail functionality is required.

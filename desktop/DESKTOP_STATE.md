## Build status (fixed)
- Packaging failure root cause: stale `app.asar` held by a running Electron process / stale release dir. Fixed by killing app processes, `npm run clean` removing all `release*` dirs, and using fresh output dirs. Unpacked build now succeeds.
- `better-sqlite3-multiple-ciphers` native binary is ABI-130 compatible with Electron 33.4.11 (Node 22) — no C++ rebuild required. `connection.js` requires only this module (plain fallback removed); if the local DB file was created unencrypted, it is replaced with an encrypted one on open.
- Added startup error logging to `%APPDATA%\adhd-planner-desktop\startup-error.log` and a dialog on init failure.
- Unpacked app launch verified: window "ADHD Planner" opens, no `startup-error.log`, `renderer.log` shows `preload API available`, encrypted `adhd-planner.db` created in userData.
- NSIS installer: blocked in this environment by `spawn EPERM` during `computeScriptAndSignUninstaller`. Unpacked dir (`release7/win-unpacked/`) builds successfully.

## Architecture
Electron main (Node) + React/Vite renderer, restricted preload, SQLCipher SQLite in userData, keytar DPAPI credential store, sync engine talking to existing Express backend.

## Dependencies
electron 33, react 18, vite 6, better-sqlite3-multiple-ciphers 11, keytar 7, zod 3.

## Structure
desktop/electron/main (index, database, security, auth, sync, ipc), preload, renderer, shared.

## Auth
System browser OAuth (PKCE, state, loopback 127.0.0.1 ephemeral). Refresh token in OS credential store; access token in memory. Native client sends X-Client-Type: native. Desktop OAuth broker on backend (`/api/v1/auth/google/desktop/start|callback|desktop-token`) uses Mongo-backed flows/handoffs with PKCE and one-time consumption.

## Encryption
Random 32-byte key stored via keytar (DPAPI on Windows); SQLite opened with `PRAGMA key`. Renderer never receives key.

## DB Schema
local_user, tasks, focus_sessions, settings, sync_outbox, sync_state, sync_operations.

## Repositories
taskRepository: getAll/getById/create/update/delete/search/getByDate/getByCategory. accountRepository: profile + bootstrap tracking.

## Outbox
Local write + outbox insert in same transaction; statuses pending/in_progress/synced/failed/conflict. Outbox rows are account-scoped (user_id column).

## Sync
`/api/v1/sync/bootstrap, push, pull, status` implemented on backend. Desktop `syncEngine.js` does real fetch push/pull with refresh-token rotation, 401 retry, idempotent SyncOperation handling, soft deletes, last-write-wins. Batch 50, reset in_progress on restart, cursor pull.

## Backend
Existing auth/task/focus endpoints reused. `/api/v1/tasks` and `/api/v1/sync` mounted. Models: Task (clientId, deletedAt, sparse unique indexes), DesktopOAuthFlow, DesktopHandoff, SyncOperation. Services: desktopOAuth (Mongo-backed), authService (exchangeGoogleCode, findOrCreateGoogleUser, startSession). 32 unit tests pass. Integration test (`sync.oauth.integration.js`) written but not executed here — `mongodb-memory-server` requires VC++ redistributable not present in this environment.

## Timezone
IANA via Intl.DateTimeFormat; UTC storage; reuse core utilities.

## Pages
Login, Overview, Tasks, Profile (minimal).

## Env
API_BASE_URL, GOOGLE_CLIENT_ID. `desktop/config.json` defaults to production `https://adhdplaneroriginal-h9b2.vercel.app`.

## Dev
`cd desktop && npm install; npm run pack` (unpacked dir) or `npm run build` (installer, may hit EPERM).

## Tests
Backend: `npm test` (32 pass). Desktop: `npm test` (no test files yet).

## Build
`npm run pack` -> `release7/win-unpacked/ADHD Planner.exe`. `npm run build` -> NSIS installer.

## Limitations
Integration test not executed (no VC++ redistributable for mongodb-memory-server). Full OAuth/sync E2E not tested (no real Google creds/live MongoDB in-session). NSIS installer not generated here.

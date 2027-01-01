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
System browser OAuth (PKCE, state, loopback 127.0.0.1 ephemeral). Refresh token in OS credential store; access token in memory. Native client sends X-Client-Type: native. Desktop OAuth broker on backend (`/api/v1/auth/google/desktop-start`, `/api/v1/auth/google/desktop-callback`, `/api/v1/auth/google/desktop-token`) uses Mongo-backed flows/handoffs with PKCE and one-time consumption. The token exchange passes the PKCE verifier to `google-auth-library` via its camelCase `codeVerifier` option (mapped to `code_verifier`); a regression test asserts the outgoing form data contains it.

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
Existing auth/task/focus endpoints reused. `/api/v1/tasks` and `/api/v1/sync` mounted. Models: Task (clientId, deletedAt, sparse unique indexes), DesktopOAuthFlow, DesktopHandoff, SyncOperation. Services: desktopOAuth (Mongo-backed), authService (exchangeGoogleCode, findOrCreateGoogleUser, startSession). 48 unit tests pass, including a regression test that captures the outgoing Google token request and asserts `code_verifier` is present. Integration test (`sync.oauth.integration.js`) written but not executed here — `mongodb-memory-server` requires VC++ redistributable not present in this environment.

## Production status
- Fix commit `18aa9b7` (send PKCE verifier to Google) is deployed to `https://adhdplaneroriginal-h9b2.vercel.app`; `/api/v1/health` reports `build: "18aa9b7"`.
- Production smoke `C:\Users\ST PRO\AppData\Local\Temp\kilo\prodSmoke.js`: 12/12 pass (register/login/me, sync bootstrap/push/pull/idempotency, refresh rotation, logout revocation, account cleanup, login-after-delete).
- Desktop E2E `node test/authFlow.e2e.js`: 50 passed, 0 failed against the mock backend (not a real Google flow).
- Real Google sign-in retry after deploy is pending the user's browser/account; the local regression and mock E2E pass, but a real Google exchange has not been re-run in-session.

## Timezone
IANA via Intl.DateTimeFormat; UTC storage; reuse core utilities.

## Pages
Login, Overview, Tasks, Profile (minimal).

## Env
API_BASE_URL, GOOGLE_CLIENT_ID. `desktop/config.json` defaults to production `https://adhdplaneroriginal-h9b2.vercel.app`.

## Dev
`cd desktop && npm install; npm run pack` (unpacked dir) or `npm run build` (installer, may hit EPERM).

## Tests
Backend: `npm test` (48 pass, including the PKCE verifier request regression). Desktop: `node test/authFlow.e2e.js` (50 passed, 0 failed against the mock backend; not a real Google flow).

## Build
`npm run pack` -> `release11/win-unpacked/ADHD Planner.exe`. `npm run build` -> x64 NSIS installer at `release11/ADHD-Planner-Setup.exe` and the generated download bundle.

## Limitations
Integration test not executed (no VC++ redistributable for mongodb-memory-server). Real Google/live MongoDB OAuth exchange not executed in-session; desktop E2E uses a mock backend.

## Release 8 workspace update
- Added a shared Daylight-style desktop shell, Overview, Tasks and Profile pages, and a task creation/edit dialog.
- Task creation, editing, completion, color changes and deletion use the local database and outbox. Profile preferences are saved locally and queued for cloud updates.
- Sync pulls the profile as well as tasks, preserves pending local edits, and retries periodically and on reconnection.
- Backend sync now supports partial task updates and paginates task changes and deletions with independent cursors. Deploy the backend changes to use the updated pagination in production.
- Built the unpacked Windows app with `npm run pack` into `release8/win-unpacked`. No installer was built.
- Data checks passed for local task persistence, pending snapshot preservation, time-zone conversion, partial task updates and cursor handling. Run the SQLite checks with Electron in Node mode using `checks/workspaceData.cjs`.
- Live account sign-in and production sync were not verified in this session.

## Release 9 planner and sync update
- Added automatic timezone detection on startup, focus and every minute. Manual mode remains fixed.
- Added Calendar, Daily Planner, Weekly Planner, Brain Dump and Focus views. Planner dates use the account timezone, with 12/24-hour labels, slot creation, drag and resize.
- Inbox and focus sessions use local storage and the sync outbox. Backend protocol version 2 supports these entities and records task deletions separately from tasks.
- Built the unpacked app in release9/win-unpacked. Frontend tests and build passed, as did targeted backend sync and desktop SQLite checks.
- Backend and frontend changes were pushed to origin/main in f4663c3. Desktop changes remain local.
- Live end-to-end sync and interactive desktop testing remain unverified.

## Release 11 Windows distribution audit
- Existing package version is `0.1.0`. Electron Builder generated `release11/ADHD-Planner-Setup.exe` (86,194,204 bytes); its Windows file and product versions are both `0.1.0`. The installer is not code-signed.
- The NSIS configuration uses `build/icon.ico`, installs per-machine (default `C:\Program Files\ADHD Planner`, with a selectable location), creates Desktop and Start Menu shortcuts, and sets `deleteAppDataOnUninstall: false`. The packaged ICO is byte-for-byte identical to `build/icon.ico`.
- The currently installed app is registered as version `0.1.0`; its executable and uninstaller exist under `C:\Program Files\ADHD Planner`. The Public Desktop and system Start Menu shortcuts both target that executable. The local database currently exists at `%APPDATA%\adhd-planner-desktop\adhd-planner.db`.
- The previous agent reports testing installation, shortcuts, uninstall/reinstall, and confirming the existing database remained unchanged. This audit confirmed the installed executable, uninstaller, shortcut targets, and database presence; it did not repeat the destructive uninstall/reinstall test or relaunch the GUI. The prior launch verification in this document was for the unpacked app.
- The generated page is `release11/download-site/index.html`. Its `./ADHD-Planner-Setup.exe` link is relative and the bundle contains that installer plus `icon.png`; the download server is development-only and binds to `127.0.0.1:4175`.
- `npm run download:test` downloaded the installer through that local server (86,194,204 bytes) and verified SHA-256 `31dbf0f57ba1b72eeb7d926a66f11ff082235d6ea4c81dce05d0a07d6388d8de` against the generated bundle. This is a local download test, not a public-hosting test.
- No release/page deployment workflow or hosting configuration exists in the checked-out project. An anonymous request to the repository Releases page returned 404, so no publicly accessible release asset or page was verified. Do not publish a public download URL until the release asset actually exists.
- To point a generated page at a future HTTPS release asset, set `DESKTOP_DOWNLOAD_URL` to that exact asset URL and run `npm run download:prepare`; the script fetches it and checks that its SHA-256 matches the built installer. Hosting still requires publishing the installer as a release asset and deploying the generated page (and icon) to a public static host, such as GitHub Pages. The complete generated bundle can alternatively be deployed together to a static host using its relative installer link.

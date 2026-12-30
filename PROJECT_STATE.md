# ADHD Planner — Final Core UX Polish State

Updated: 2026-12-27

## ADHD focus and deployment preparation

- Extended the existing Brain Dump conversion and task form with energy levels.
- Added Focus space with energy/time suggestions, a resumable timer, and
  explicitly saved session history. Daily Planner and Overview link to Focus.
- Added `GET` and `POST /api/v1/focus-sessions` and shared validation.
- Refreshed typography, spacing, surfaces, dashboard styling, and responsive
  focus layouts while retaining the existing theme controls.
- Added a Vercel Express entry point and frontend route rewrites. See
  `docs/VERCEL.md` for the two-project deployment setup and plan limitations.
- API contracts are documented in `docs/API.md`.
- Verification completed with `npm test` (21 passing) and `npm run build`.
  Live Vercel deployment and database-backed focus flows remain unverified.

## Executive summary

The existing application has been polished without introducing new hubs or
clients. The current implementation now provides:

- Reusable timezone-aware date and time controls.
- Today, Tomorrow, and Next Week shortcuts.
- Locale-aware date previews.
- Improved task creation/editing, recurrence, and validation.
- All Tasks as the default Tasks view.
- Improved Daily/Weekly Planner navigation and empty states.
- A global accent/theme token system with Light, Dark, and System support.
- Google GIS prompt with a secure redirect fallback.
- Bearer authentication, refresh-token rotation in HttpOnly cookies, request
  IDs, and structured errors.

## Improvements completed

### Reusable date picker

- `frontend/src/components/DatePicker.jsx`
- Native date/time inputs remain accessible and mobile-friendly.
- Today, Tomorrow, and Next Week shortcuts.
- Locale-aware date preview.
- Uses authenticated IANA timezone.
- Converts selected local date/time to UTC before API submission.
- Invalid/missing values are handled safely.

### Task form

- Deadline and scheduled start/end use the reusable date picker.
- Priority, category, estimate, recurrence, and status remain clear.
- Weekly recurrence requires weekday selection.
- Field-level validation errors are displayed.
- Submission is disabled while saving.
- Existing task data is preserved during editing.

### Tasks page

- All Tasks is the default view.
- Inbox, Next Up, In Progress, Completed, and Someday remain available.
- Search, priority, category, due-date range, sorting, pagination, and count.
- Task stage movement and immediate feedback.

### Daily Planner

- Reusable timezone-aware date navigation.
- Create New Task dialog.
- Searchable existing task selector.
- Scheduled/unscheduled/completed separation.
- Top 3, daily progress, recovery, and time blocks.

### Weekly Planner

- Reusable date navigation.
- Week navigation without invalid date rendering.
- Seven-day grouping.
- Workload, completed count, overdue tasks, and task movement.
- Invalid task dates are skipped per record with meaningful logging.

### Design and accessibility

- Central CSS variables for accent, soft accent, contrast, and RGB values.
- Accent Color applies to primary actions, active navigation, focus, links,
  checkboxes, progress, and selected controls.
- Light, Dark, and System appearance remains centralized.
- Calm Mode remains persisted.
- Responsive date controls and planning dialogs.
- Visible labels, keyboard focus, validation, loading, empty, and error states.

### Google authentication

- Official GIS button remains available.
- One Tap prompt is optional and only initiated by the user.
- Browser-blocked sign-in shows a clear error.
- Secure redirect fallback uses backend authorization-code OAuth.
- Backend verifies Google's ID token and creates/links the application user.
- Client Secret remains backend-only.
- Real login/registration still requires the Google redirect URI to be registered
  and a successful browser OAuth test.

### Cross-platform API readiness

- Bearer access-token middleware verified.
- Refresh-token rotation verified with a unique `jti` nonce; rotation is now
  atomic (`findOneAndUpdate`) so concurrent refresh requests cannot both
  rotate the same token. Reused refresh tokens are rejected and treated as
  theft, revoking all of the user's sessions.
- Browser clients receive the refresh token exclusively in an `HttpOnly`,
  `Secure`, `SameSite=None` cookie (`path=/api/v1/auth`,
  `Max-Age` = `REFRESH_TOKEN_EXPIRES_IN`); the cookie value is never in the
  JSON response to browsers and never readable by frontend JavaScript.
- Native clients (Windows .exe, Android .apk) send `X-Client-Type: native`
  and present the refresh token from platform-protected storage in the
  `Authorization` header or body; the response then includes the refresh
  token. No cookie assumptions are forced on native clients.
- CSRF: `csrfToken` cookie plus `X-CSRF-Token` header for browser mutations;
  skipped for cookie-less native clients.
- Request IDs propagate from frontend to backend.
- Structured request/error logs omit secrets and tokens.
- Consistent validation details and request IDs.
- User-scoped task and profile operations remain in place.
- API documentation updated.

## Verification performed

- `npm test` — 21 tests passed (including bearer middleware and refresh
  rotation/reuse tests).
- `npm run build` — frontend production build passed.
- Frontend resilience fixes:
  - `AuthErrorBoundary` catches render errors in the route tree so an
    authentication or API failure never shows a blank page; it shows a
    recovery UI with a link to the login page.
  - `init()` has a 10-second timeout so `isLoading` always resolves to
    `false` even if the backend is unreachable; guests see the login page
    instead of a white page.
  - `init()` promise rejection is caught in `App.jsx` to prevent unhandled
    promise rejections.
- `validateAuthConfig()` logs warnings instead of throwing, so a missing or
  identical JWT secret never crashes the backend. Separate
  `JWT_ACCESS_SECRET`/`JWT_REFRESH_SECRET` are still strongly recommended
  for production.
- Browser checks:
  - Date picker: Today/Tomorrow/Next Week shortcuts; locale-aware preview;
    task creation returned HTTP 201 with UTC due date.
  - Daily Planner: existing task selector; adding a task returned HTTP 200.
  - Weekly Planner: date navigation rendered without errors.
  - Tasks: All Tasks default with task count.
  - Recurrence: weekly creation HTTP 201; missing weekday shows field error.
  - API diagnostics: invalid payload HTTP 400 with request ID and details.
  - Google: GIS failure fallback; redirect fallback reached Google
    (`redirect_uri_mismatch` until the redirect URI is registered).
- Backend auth lifecycle (unit-tested):
  - Access token in frontend memory only; never written to
    localStorage/sessionStorage.
  - Refresh token in HttpOnly cookie only for browsers; `refreshToken`
    absent from JSON responses to browser clients.
- Cookie attributes: `HttpOnly`, `Secure` in production,
  `SameSite=None` in production / `Lax` in development,
  `Path=/api/v1/auth`, `Max-Age` from `REFRESH_TOKEN_EXPIRES_IN` (default 30 days).
  - Refresh rotation revokes the old token atomically; reused or expired
    refresh tokens are rejected with HTTP 401.
  - Reused refresh token triggers revocation of all user sessions.
  - Logout revokes the token and clears cookies; logout-all revokes all
    sessions.
  - CORS with `credentials: true` from `CLIENT_ORIGIN`.
- Browser date picker / Daily / Weekly / Tasks / recurrence checks from the
  previous release remain valid.
- Bearer middleware tests passed.
- Refresh rotation/reuse tests passed.
- Recurrence, timezone, invalid-date, task ownership filter, and pagination
  tests passed.

## Manual configuration required

Google OAuth:

1. Add `http://localhost:4000/api/v1/auth/google/callback` to Authorized
   redirect URIs.
2. Set `GOOGLE_REDIRECT_URI=http://localhost:4000/api/v1/auth/google/callback`
   in `backend/.env`.
3. Keep `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` backend-only.
4. Test a real login and registration through the redirect fallback.

JWT:

- Configure separate `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` values for
  production. The server logs a warning (does not crash) if they are missing
  or identical; the legacy `JWT_SECRET` fallback is accepted for both with a
  warning. Set separate secrets before production deployment.
- `REFRESH_TOKEN_EXPIRES_IN` (default `30d`) — inactivity limit. The refresh
  token expires 30 days after issuance. Each rotation creates a new token
  with a fresh 30-day window, so active users can stay logged in
  indefinitely as long as they use the app at least once every 30 days.
- `ABSOLUTE_SESSION_EXPIRES_IN` (default `90d`) — absolute session limit.
  Regardless of activity, a session cannot exceed 90 days from its origin.
  This is enforced server-side during refresh-token rotation; expired
  sessions are rejected with HTTP 401 and all user sessions are revoked.
- `ACCESS_TOKEN_EXPIRES_IN` (default `15m`) — short-lived access token.

Cookies and CORS (production):

- Set `CLIENT_ORIGIN` and `FRONTEND_URL` to the production frontend origin.
  The backend accepts credentialed requests only from listed origins.
- Refresh cookies use `Secure` and `SameSite=None` in production, which works
  for same-origin and cross-origin (separate Vercel projects) deployments.
  Behind a TLS-terminating proxy, ensure the proxy forwards the protocol so
  cookies are marked Secure over HTTPS.
- Native clients (Windows, Android) send `X-Client-Type: native` and store
  the refresh token from the response body in platform-protected storage; no
  cookie changes are required for them.

## Production incident: blank page after deploy

**Root cause:** Commit `500c3e7` added `validateAuthConfig()` that threw in
production when `JWT_ACCESS_SECRET`/`JWT_REFRESH_SECRET` were missing or
identical (the user's production backend only had `JWT_SECRET`). While the
Vercel handler path (`api/index.js` → `app.js`) does not call
`validateAuthConfig()`, the frontend had no recovery path if auth
initialization failed or hung: `init()` was called without `.catch()`,
had no timeout, and there was no Error Boundary — a stuck or rejected auth
restore left `isLoading: true` forever, all route guards rendered `null`,
and the result was a completely white page with an unhandled error.

**Fix:**
- `validateAuthConfig()` now logs warnings instead of throwing (never
  crashes the server).
- `AuthErrorBoundary` wraps all routes so render errors show a recovery UI
  with a link to `/login` instead of a blank page.
- `init()` has a 10-second timeout via `Promise.race`, guaranteeing
  `isLoading` becomes `false` even if the backend is unreachable.
- `init()` rejection is caught in `App.jsx` to prevent unhandled promise
  rejections.

**Vercel environment variables required (backend):**
- `JWT_ACCESS_SECRET` — production access-token signing secret
- `JWT_REFRESH_SECRET` — production refresh-token signing secret
- `JWT_SECRET` — legacy fallback (accepted with a warning)
- `CLIENT_ORIGIN` — production frontend origin (CORS)
- `FRONTEND_URL` — production frontend URL (OAuth redirect)
- `MONGODB_URI` — database connection string
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`

## Production incident: refresh cookie not issued after login

**Root cause:** Commit `500c3e7` refactored `sendTokenResponse()` in
`backend/src/controllers/authController.js` and removed the
`setAuthCookies(res, refreshToken)` call. The call was never restored in
the `register`, `login`, or `google` controller methods, so the
`refreshToken` HttpOnly cookie was never issued for browser clients.
Only `googleCallback` called `setAuthCookies` directly. Without the
cookie, `POST /api/v1/auth/refresh` had no token to validate and
returned HTTP 401, forcing users to log in again after every page
reload.

**Fix:** Added `setAuthCookies(res, refreshToken)` back into
`sendTokenResponse()` for browser clients (non-`X-Client-Type: native`).
Native clients continue to receive the refresh token in the JSON body
and no cookie is set. Cookie attributes: `HttpOnly`, `Secure` in
production, `SameSite=None` in production / `Lax` in development,
`Path=/api/v1/auth`, `Max-Age` from `REFRESH_TOKEN_EXPIRES_IN`.

## Remaining limitations

- Real Google login/registration is not claimed until a browser OAuth test
  succeeds after the redirect URI is registered.
- Database integration tests still require a dedicated test database.
- End-to-end auth lifecycle tests (real browser tab reuse, cookie inspection,
  native client flows) were not executed against a live deployment; they
  should be repeated after `CLIENT_ORIGIN`/JWT secrets are configured for
  the target environment.
- Calendar, Habits, Goals, Money, Windows, and Android clients are not part of
  this phase; the native-client authentication contract (response body
  refresh token + platform storage) is designed but not yet implemented by a
  native client.
- The API is ready for independent clients through versioned REST, Bearer
  authentication, refresh-token rotation, consistent errors, and user-scoped
  services.

- Real Google login/registration is not claimed until a browser OAuth test
  succeeds after the redirect URI is registered.
- Database integration tests still require a dedicated test database.
- End-to-end auth lifecycle tests (real browser tab reuse, cookie inspection,
  native client flows) were not executed against a live deployment; they
  should be repeated after `CLIENT_ORIGIN`/JWT secrets are configured for
  the target environment.
- Calendar, Habits, Goals, Money, Windows, and Android clients are not part of
  this phase; the native-client authentication contract (response body
  refresh token + platform storage) is designed but not yet implemented by a
  native client.
- The API is ready for independent clients through versioned REST, Bearer
  authentication, refresh-token rotation, consistent errors, and user-scoped
  services.

## Files changed

### Frontend

- `frontend/src/components/DatePicker.jsx`
- `frontend/src/components/TaskForm.jsx`
- `frontend/src/components/GoogleLogin.jsx`
- `frontend/src/components/AuthErrorBoundary.jsx` — catches render errors in
  the route tree; shows recovery UI instead of a blank page.
- `frontend/src/pages/DailyPlanner.jsx`
- `frontend/src/pages/WeeklyPlanner.jsx`
- `frontend/src/pages/Tasks.jsx`
- `frontend/src/lib/api.js` — single-flight refresh, 401/session-lost signal,
  `onUnauthenticated` handler.
- `frontend/src/store/authStore.js` — in-memory access token only; session
  restore no longer gated on sessionStorage; localStorage session marker;
  refresh token dropped from browser state; 10-second init timeout.
- `frontend/src/App.jsx` — unauthenticated handler clears session and
  redirects to login; `init()` rejection caught; routes wrapped in
  `AuthErrorBoundary`.
- `frontend/src/styles.css`

### Backend

- `backend/src/controllers/authController.js` — browser vs native refresh-token
  responses (`X-Client-Type`), `HttpOnly` cookie with `Max-Age`, consistent
  cookie clear options.
- `backend/src/services/authService.js` — exported `parseMs`; atomic
  refresh-token rotation with reuse/theft detection.
- `backend/src/services/authService.test.js` — updated for atomic rotation.
- `backend/src/models/RefreshToken.js` — added `sessionOriginAt` field for
  absolute session lifetime tracking.
- `backend/src/config/env.js` — `validateAuthConfig()` logs warnings instead
  of throwing; `REFRESH_TOKEN_EXPIRES_IN` default changed to 30d;
  added `ABSOLUTE_SESSION_EXPIRES_IN` (default 90d).
- `backend/src/server.js` — calls `validateAuthConfig()` on startup (warning
  only).
- `backend/src/middleware/authMiddleware.js`
- `backend/src/middleware/authMiddleware.test.js`
- `backend/src/middleware/requestContextMiddleware.js`
- `backend/src/middleware/errorHandler.js`
- `backend/src/services/taskService.test.js`
- `backend/src/services/taskSchema.test.js`
- `backend/src/services/timezone.test.js`

### Shared core

- `packages/core/src/schemas/taskSchema.js`
- `packages/core/src/schemas/planningSchema.js`
- `packages/core/src/timezones/timeZone.js`

### Documentation

- `docs/API.md`
- `docs/GOOGLE_SETUP.md`
- `docs/VERCEL.md`
- `PROJECT_STATE.md`

## Unified calendar system (this phase)

### Goal

A single shared scheduling engine powers the Main Calendar, Daily Planner, and
Weekly Planner. All three views read/write the same `Task` records
(`scheduledStart`/`scheduledEnd`/`dueDate` in MongoDB, stored as UTC) through the
existing task APIs, so a change made in one planner is immediately reflected in
the others.

### Backend & API

- `packages/core/src/schemas/taskSchema.js`: added `scheduledFrom`/`scheduledTo`
  to `taskListQuerySchema` for server-side scheduled-range filtering.
- `backend/src/repositories/taskRepository.js`: `list`/`count` now filter by
  `scheduledStart` range and match `category` case-insensitively; added
  `listCategories(userId)` returning distinct categories.
- `backend/src/controllers/taskController.js`: added `categories` handler.
- `backend/src/routes/taskRoutes.js`: added `GET /api/v1/tasks/categories`
  (mounted before `/:id`).
- Reused existing `POST /api/v1/tasks`, `PATCH /api/v1/tasks/:id`,
  `POST /api/v1/tasks/:id/reschedule`, and `GET /api/v1/tasks` for create,
  move/resize, and range fetch. No new task collection or duplicate system.
- Timezone-safe: backend stores UTC; frontend converts via the shared
  `@adhd-planner/core` timezone utilities (`getLocalDayRange`,
  `getLocalWeekRange`, `zonedDateTimeToUtc`, `getLocalDateKey`).

### Frontend

New shared engine:
- `frontend/src/lib/calendarUtils.js` — date/time helpers (day/week/month
  grids, UTC<->local conversion, time formatting, duration, overlap).
- `frontend/src/hooks/useCalendar.js` — tasks/categories state, range fetch,
  optimistic create/update/delete/toggle/resize/move with rollback on API
  failure, drag-and-drop state, current-time tracking.
- `frontend/src/components/calendar/` — `CalendarView`, `CalendarHeader`,
  `Timeline` (hourly ruler + current-time indicator), `MonthView`,
  `CalendarTaskCard` (move + resize handle + focus toggle), `TaskEditorModal`,
  `ExistingTaskSelector`.

Pages:
- `frontend/src/pages/Calendar.jsx` — new Main Calendar (Month/Week/Day views,
  Today/Prev/Next, view selector, Add New Task, Add Existing Task).
- `frontend/src/pages/DailyPlanner.jsx` — rewritten as a single-day hourly
  timeline; old "Add a Time Block → Schedule" modal removed; scheduling fully
  handled by the shared calendar engine.
- `frontend/src/pages/WeeklyPlanner.jsx` — rewritten as exactly seven day
  columns with an hourly timeline; no month calendar.
- `frontend/src/pages/Tasks.jsx` — UI redesign only (no calendar); category
  filter is now a real dropdown of distinct categories backed by
  `GET /api/v1/tasks/categories`, case-insensitive; search + category filtering
  work together; empty results handled.
- `frontend/src/App.jsx`, `frontend/src/components/PageShell.jsx` — Calendar
  route and nav item added.
- `frontend/src/lib/api.js` — added `getTaskCategories`.
- `frontend/src/styles.css` — calendar component styles (light/dark, responsive).

### Design

- Respects the user's profile `accentColor` (existing `--accent` token) for
  primary buttons, active dates, selection, highlights.
- Light/dark/system theme via existing `applyAppearance`; calm mode preserved.
- HTML5 pointer-based drag-and-drop (no new large dependency); touch-friendly.
- Responsive: hour rows and header adapt on mobile; horizontal scroll for
  week view.

### Verification

- `npm test` — 21 backend tests pass.
- `npm run build -w frontend` — production build passes.
- Backend APIs remain versioned REST (`/api/v1`), Bearer-authenticated, and
  reusable by future Windows/Android clients.

### Remaining limitations

- Real end-to-end drag-and-drop against a live MongoDB deployment was not
  executed (requires a running backend and authenticated session).
- Visual resize handle changes `scheduledEnd`; duration can also be edited in
  the task modal.
- Recurring series occurrences are displayed but not re-generated on drag.

## Timezone handling update

### Account settings and migration

- `timeZone` is the canonical IANA timezone. New accounts use automatic
  mode and initially fall back to UTC until device detection completes.
- `timeZoneMode` can be automatic or manual. Automatic mode follows the
  active device on session initialization and when the app regains focus.
  Manual mode preserves the selected zone across devices.
- Existing accounts without a mode are treated as manual to preserve their
  existing selection. The legacy `timezone` field remains readable during
  migration and is no longer written by settings updates.
- Automatic mode uses the most recently active device's zone for the account.
  Users who need a stable zone across devices should select manual mode.
- The migration script is available from the repository root with
  `npm run migrate:timezones -w backend` for a dry run. After reviewing the
  result and backing up the collection, use `-- --apply` to write changes.
  Conflicting values are skipped unless `--prefer-canonical` or
  `--prefer-legacy` is explicitly supplied. Invalid values are skipped.
  Review conflicts before choosing a policy. The migration has not been
  executed against the deployed database.

### Calendar and clock

- Main Calendar, Daily Planner and Weekly Planner share the same selected
  timezone and timeline. Local date keys are advanced as calendar dates;
  UTC query boundaries are calculated for the selected IANA zone.
- Day timelines use elapsed minutes between local midnights. DST transition
  days can have 23 or 25 hours, and transition labels include UTC offsets.
  Dragging, resizing and slot creation use the same time axis.
- Local times in a DST gap move forward by the gap. Ambiguous repeated
  times entered in a form choose the earlier instant. Timeline slots can
  identify either occurrence directly.
- The browser samples the existing health endpoint at session initialization
  and on focus or visibility changes after five minutes. The current-time
  indicator advances locally using monotonic elapsed time, updating every
  15 seconds. If sampling fails, the device clock is used until a later
  successful sample. No server timer or continuous polling is required.
- Task timestamps remain UTC instants. Recurring templates preserve an IANA
  zone and local start time so generated occurrences retain their wall time
  across DST. Legacy templates use the account zone when no series zone exists.
- Daily reminders use the account timezone. Initialization waits for device
  timezone synchronization before syncing reminders.

### Verification

- Backend and frontend test suites and the production build passed.
- Tests cover six regions, date and week boundaries, DST gaps and repeated
  hours, recurring schedules, timeline drag coordinates and clock drift.
- Browser checks confirmed matching current-time labels in the Main Calendar,
  Daily Planner and Weekly Planner after switching the test account to Tokyo.
  The original timezone was restored. Daily next-day and Today navigation
  were also checked.
- A production database migration and live DST transition test remain unrun.

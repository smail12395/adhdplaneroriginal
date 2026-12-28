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
- Bearer authentication, refresh rotation, request IDs, and structured errors.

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
- Refresh-token rotation verified with a unique `jti` nonce.
- Reused refresh tokens are rejected.
- Request IDs propagate from frontend to backend.
- Structured request/error logs omit secrets and tokens.
- Consistent validation details and request IDs.
- User-scoped task and profile operations remain in place.
- API documentation updated.

## Verification performed

- `npm test` — 18 tests passed.
- `npm run build` — frontend production build passed.
- Browser date picker:
  - Today/Tomorrow/Next Week shortcuts worked.
  - Locale-aware date preview worked.
  - Task creation returned HTTP 201 with UTC due date.
- Browser Daily Planner:
  - Existing task selector populated.
  - Adding an existing task returned HTTP 200.
- Browser Weekly Planner:
  - Date navigation did not render errors.
- Browser Tasks:
  - All Tasks defaulted and displayed task count.
- Browser recurrence:
  - Weekly task creation returned HTTP 201.
  - Missing weekday validation displayed field-level error.
- Browser API diagnostics:
  - Invalid payload returned HTTP 400 with request ID and field details.
- Browser Google:
  - GIS failure showed a clear fallback.
  - Redirect fallback reached Google.
  - Google reported `redirect_uri_mismatch` until the URI is registered.
- Bearer middleware tests passed.
- Refresh rotation/reuse tests passed.
- Recurrence, timezone, invalid-date, task ownership filter, and pagination tests
  passed.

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
  production. The current local legacy `JWT_SECRET` fallback remains only for
  compatibility.

## Remaining limitations

- Real Google login/registration is not claimed until a browser OAuth test
  succeeds after the redirect URI is registered.
- Database integration tests still require a dedicated test database.
- Calendar, Habits, Goals, Money, Windows, and Android clients are not part of
  this phase.
- The API is ready for independent clients through versioned REST, Bearer
  authentication, refresh-token rotation, consistent errors, and user-scoped
  services; production JWT separation and real OAuth testing remain manual.

## Files changed

### Frontend

- `frontend/src/components/DatePicker.jsx`
- `frontend/src/components/TaskForm.jsx`
- `frontend/src/components/GoogleLogin.jsx`
- `frontend/src/pages/DailyPlanner.jsx`
- `frontend/src/pages/WeeklyPlanner.jsx`
- `frontend/src/pages/Tasks.jsx`
- `frontend/src/lib/api.js`
- `frontend/src/store/authStore.js`
- `frontend/src/styles.css`

### Backend

- `backend/src/controllers/authController.js`
- `backend/src/services/authService.js`
- `backend/src/routes/authRoutes.js`
- `backend/src/middleware/authMiddleware.js`
- `backend/src/middleware/authMiddleware.test.js`
- `backend/src/services/authService.test.js`
- `backend/src/services/taskService.test.js`
- `backend/src/services/taskSchema.test.js`
- `backend/src/services/timezone.test.js`
- `backend/src/middleware/requestContextMiddleware.js`
- `backend/src/middleware/errorHandler.js`

### Shared core

- `packages/core/src/schemas/taskSchema.js`
- `packages/core/src/schemas/planningSchema.js`
- `packages/core/src/timezones/timeZone.js`

### Documentation

- `docs/API.md`
- `docs/GOOGLE_SETUP.md`
- `PROJECT_STATE.md`

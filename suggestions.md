# Daylight frontend functionality review

## Verification scope

Reviewed the frontend source, styles and configuration, including all nine routes, shared components, API client and session store. Followed relevant backend routes and services to understand data flow. Only this report was edited.

### Results from this review

| Check | Result |
| --- | --- |
| Functional unit tests | Passed, 17 tests across task schemas, focus schemas, task ranking/list metadata, timezone and recurrence calculations. Ran each test file directly with Node. |
| API client request construction | Passed, 35 methods checked with a mocked fetch for expected URL and HTTP method, including representative query encoding and JSON parsing. This does not verify backend persistence or complete payload semantics. |
| Local HTTP | `GET /api/v1/health` and `GET /api/v1/auth/google/config` returned 200. Health reported database disconnected and Google client ID was null. |
| Production build | Blocked in this run by an `esbuild spawn EPERM` error. |
| Browser and database workflows | Not verified. No connected database was used and no real accounts or records were modified. UI findings below are source-based. |

The inventory distinguishes code findings from runtime results. A successful request-construction check does not establish that a page works end to end.

## Functionality inventory

### Login and registration — `/login`, `/register`

- Email/password sign-in, account creation, client-side required/email/password confirmation validation, loading and error messages, links between fo7rms, and navigation to Overview. Client sends `POST /auth/login` and `POST /auth/register` and stores the returned session in the auth store.
- Google button loads the Google SDK, obtains configuration from `GET /auth/google/config` unless overridden, and sends the credential to `POST /auth/google`. A redirect fallback points to `/auth/google/start` and the backend callback returns to login with a success marker.
- Session restoration uses `POST /auth/refresh` when a local session marker exists. Private routes redirect guests to login. Requests can retry after refresh and clear the local session when restoration fails.
- **Status** — client request construction and Google configuration HTTP checked. Actual account creation, sign-in, restoration and Google consent remain unverified. Google was unconfigured in the isolated check.
- **Suggestion** — preserve the login form and its error on invalid credentials. The generic 401 handler can redirect to `/login` even for a failed login request, losing the message. Verify with a test account. The Google SDK is included in `index.html` and also injected by the login component. Use one loader to avoid duplicate loading.

### Overview — `/`

- Navigation to all workspace pages, profile shortcut, Getting Started expansion, date display, progress and open-task counts, connection indicator, task capture and completion/reopening, task-list shortcut and Focus links.
- Loads `GET /tasks`, creates via `POST /tasks`, toggles via `PATCH /tasks/:id`. Energy and available-time controls rank the loaded tasks locally with shared `rankTasks`. Focus links pass the task ID to `/focus`.
- **Status** — request construction checked, UI and persistence unverified. Code findings below.
- **Suggestions** — the default task request returns at most 50 items, so counts, progress and suggestions can be incomplete. Use a summary endpoint or aggregate server-side. A failed create leaves an unsaved local task visible, and a failed toggle does not roll back. Show a retry or restore the previous state. The Search tasks button opens Tasks without focusing search. Make that action discoverable or focus the search field. Getting Started is informational and its steps do not navigate.

### Brain Dump — `/brain-dump`

- Quick capture, search, unprocessed/processed filter, edit title/notes/priority/category/estimate, delete with confirmation, convert to task with editable title/description/priority/energy/category/estimate/deadline, and open Tasks after conversion.
- Uses `GET/POST /inbox`, `PATCH/DELETE /inbox/:id`, and `POST /inbox/:id/convert`. Conversion creates a task and marks the inbox item processed in the backend. Conversion does not schedule a day unless a due date is supplied.
- **Status** — request construction and conversion schema checked. Persistence and UI unverified.
- **Suggestions** — inbox listing defaults to 50 and the page has no pagination. Add pagination or load more. Conversion uses a browser-local datetime input and converts it to UTC, while the task form uses the profile timezone. Align these controls and test with different browser and profile timezones. Clear success notices after subsequent actions.

### Tasks — `/tasks`

- All Tasks and Inbox, Next Up, In Progress, Completed and Someday tabs. Search title/description, filter priority/category/due dates, sort by update/due date/priority, view count and paginate.
- Create/edit with title, description, priority, status, energy, category, estimated minutes, deadline, scheduled start/end and recurrence. Date shortcuts support Today, Tomorrow, Next Week and clearing. Weekly and selected-weekday recurrence require a weekday. Complete/reopen, change stage and delete with confirmation.
- Uses `GET /tasks` with filters and `includeMeta`, `POST /tasks`, `PATCH /tasks/:id` and `DELETE /tasks/:id`. The backend validates task fields and recurrence. The date picker converts local selections to UTC.
- **Status** — request construction, task schemas, list metadata and recurrence unit tests passed. Full CRUD and UI unverified.
- **Suggestions** — reset page to 1 when filters change, and debounce search/category requests. Older responses can overwrite newer results. The due-to query uses an exclusive midnight boundary, so a selected end date may omit tasks on that date. Priority sorting currently sorts text values, which can place medium before high. Use explicit priority ranks.
- Recurrence can be saved, but `POST /tasks/recurring/generate` has no frontend caller and no generation trigger was found in the reviewed planner flow. Confirm whether another scheduler exists. Add a generation mechanism and verify occurrence boundaries and series edits before advertising automatic repeats. Weekly and selected-weekdays currently use the same backend logic, so consider merging the controls.

### Daily Planner — `/planner/daily`

- Date selection and shortcuts, quick task capture for a day, full new-task form, search/select existing unscheduled tasks, top-three priorities, progress, list/timeline views, complete/reopen, Focus links, time-block creation, and recovery actions to move or skip unfinished tasks.
- Loads `GET /planner/today`, `GET /planner/recovery`, `GET /tasks` and `GET /time-blocks` for the returned range. Uses task create/update, `POST /tasks/:id/reschedule`, `POST /tasks/:id/skip` and `POST /time-blocks`.
- **Status** — request construction checked. Planner grouping, blocks and mutations unverified against a database.
- **Suggestions** — the API parses date-only query values as UTC midnight before calculating the user's local day. A selected date can become the previous day in western timezones. Reproduced in the shared date calculation with `2026-12-30` and `America/New_York`, which resolves to December 29. Parse a local date key in the user's timezone or send a timezone-aware instant.
- Existing-task selection loads at most 100 tasks. Search is local and excludes tasks already on the selected day, so older candidates may be missing. Use server-side filtering and pagination. Cancel does not clear selected IDs. Batch rescheduling can partly succeed before an error, so report individual outcomes and reload.
- Time blocks can be created but cannot be edited or removed from the UI although API methods exist. Add controls if blocks are intended to be maintained. Require valid start/end inputs and use the profile timezone consistently. The timeline displays a generic name when a block has no title, even if it references a task. Show the linked task title.
- The text says to choose three priorities, but the UI automatically sorts by priority. Reword the text or add manual selection. Recovery action labeled Today moves to the selected planner date. Rename it when viewing another day. A date change or reload failure can reject the uncaught load promise. Handle it locally.

### Weekly Planner — `/planner/weekly`

- Previous/next week, date selection, seven-day grouping, workload totals, completed and overdue counts, move tasks between days, and move overdue tasks to today.
- Loads `GET /planner/week` and `GET /planner/recovery`; movement uses `POST /tasks/:id/reschedule`. The backend uses the saved first day of week for its range.
- **Status** — request construction and shared week-boundary tests passed. UI and persistence unverified.
- **Suggestions** — the same date-only parsing issue can select the wrong week near a boundary. Day labels use browser-local date formatting while grouping uses the profile timezone. Use consistent timezone-aware date keys and labels. Rescheduling with only `dueDate` clears scheduled start/end in the backend, including when adding an existing task in Daily Planner. Decide whether to preserve or shift scheduled times and communicate the result.

### Focus — `/focus`

- Open a task from a link or select a suggested task, choose 5/15/25/45-minute duration, start/pause/resume/end, mark linked task complete, save/discard a session, browse tasks, change energy and available time, clear selection, and view recent sessions. Timer state is stored per user in local storage and restored on return.
- Uses `GET /tasks/:id`, `GET /tasks/suggestions`, `PATCH /tasks/:id`, and `GET/POST /focus-sessions`. Session saving sends start/end timestamps, elapsed seconds, outcome and optional task ID.
- **Status** — focus schema tests and request construction passed. Timer interaction and history persistence unverified.
- **Suggestions** — a running or paused session prevents a new task link from replacing the existing selection. Explain that state when opening a different task. Verify refresh, elapsed time after backgrounding and automatic completion in a browser. If task completion succeeds but suggestion refresh fails, the combined error handler can make the successful action look failed. Separate those messages.

### Profile and settings — `/profile`

- Load profile, edit name/avatar URL/timezone/locale/time format, set first day of week, theme, accent, preferred energy, notifications, calm mode and default focus/energy. Save updates and preview appearance. View email, account creation date and Google connection status.
- Change password for accounts with a password, log out, log out all sessions, and confirm account deletion. Uses `GET/PATCH /users/me`, `PATCH /users/me/password`, `POST /auth/logout`, `POST /auth/logout-all` and `DELETE /users/me`.
- **Status** — request construction checked. Saving, password changes, logout and deletion were not exercised against a live account.
- **Suggestions** — automatic timezone sync runs on sign-in and window focus and can overwrite a manually selected timezone. Offer an explicit automatic timezone option. Time format, preferred energy and default planning values are saved but the timer and recommendation defaults are hard-coded. Apply the settings or remove unused controls. Notifications has no visible notification delivery flow in the frontend. Explain or remove the toggle until implemented.
- The avatar URL is saved but the visible profile avatar uses an initial. Display the image with a fallback or remove the field. Check the profile navigation against the shared shell and keep routes consistent.
- Account deletion service removes tasks, refresh tokens and the user, but no deletion of inbox items, time blocks or focus sessions was found in that service. Verify cleanup and define retention before enabling deletion for real accounts.

## Shared UI and cross-page findings

- `App.jsx` handles route gating, session initialization, timezone sync and error recovery. `PageShell` provides navigation for most workspace pages. `ToastHost` displays action feedback. `DatePicker`, `TaskForm`, `TaskList`, `GoogleLogin` and `GettingStarted` provide reusable controls. Appearance applies theme/accent/calm settings to document attributes and CSS variables.
- **Code finding** — multiple controls display dates using browser defaults without passing the profile locale, timezone or time format. The profile locale accepts arbitrary strings, which can cause `Intl.DateTimeFormat` to throw. Validate locale and centralize date formatting.
- **Code finding** — dashboard task counts include archived tasks as open, and planner range queries can include archived tasks. Define whether Someday belongs in active plans and progress totals.
- **Code finding** — daily time blocks and task scheduled times are separate data paths. Creating a block does not update the task's scheduled fields, which drive the Daily Planner's scheduled/unscheduled list. Define one source of truth and synchronize or clearly separate them.
- **Code finding** — task and planner list limits can silently truncate summaries. Include tests with more than 50 and 100 records. Brain Dump conversion, Tasks, Daily/Weekly Planner and Focus all share task data, so verify changes across page transitions.
- **Design review** — styles include responsive layouts and focus indicators. Actual desktop/mobile rendering, keyboard navigation, contrast, dialog focus trapping and dark-mode readability remain unverified. Some form labels lack explicit input associations. Associate labels and verify keyboard behavior.
- **Unused API client methods** — dashboard summary, recurring generation, time-block update/delete and `me` have no direct page callers. Keep methods if needed by a planned workflow, otherwise remove unused client surface after checking other consumers.

## Recommended verification order

1. Use an isolated test database and test account. Run registration, login, reload/refresh and logout, then verify invalid-form feedback and offline behavior.
2. Capture a Brain Dump item, edit it, convert it, locate it in Tasks, move its stage, schedule it in Daily Planner, move it in Weekly Planner, complete it in Focus and confirm all views after reload.
3. Exercise task filters, pagination, recurrence generation, date boundaries, time-block overlap and recovery. Test in both positive and negative UTC offsets and across daylight-saving changes.
4. Save profile preferences and check their effects across pages. Verify password changes, logout-all and deletion with disposable accounts only. Test Google sign-in with configured test credentials.
5. Check all routes on desktop and mobile, including keyboard-only use and dark mode. Add automated browser tests and API integration tests using isolated persistence to cover these flows.


## UI recommendations by page

These are source-based recommendations. Validate them with a rendered desktop and narrow-screen review.

| Page | Suggested improvement |
| --- | --- |
| Login | Associate labels and errors with inputs, add a password visibility control and make failed sign-in feedback visible beside the form. Explain Google availability when it is unconfigured. |
| Register | Show password requirements before submission and connect confirmation errors to the relevant field. Use the same spacing and feedback patterns as Login. |
| Overview | Keep quick capture and the next suggested task prominent. Give unsynced items an explicit retry action. Make Getting Started steps navigable and label the search shortcut clearly. |
| Brain Dump | Label capture and search inputs, distinguish an empty inbox from no search results, and link a converted item directly to its new task. Use a clearly labeled conversion dialog with consistent date handling. |
| Tasks | Label both date filters, reset pagination on filter changes, and group advanced filters and recurrence settings. Keep the primary add action visible and provide descriptive labels for icon actions. |
| Daily Planner | Use the selected date in headings instead of always saying today. Explain whether top priorities are automatic. Give time blocks visible edit/delete controls if supported and show linked task names. |
| Weekly Planner | Make the destination selector explicit with a Move to label. Use profile timezone consistently for labels. On narrow screens, use a readable day-by-day view and keep week navigation accessible. |
| Focus | Explain why selection is disabled during a session. Separate task-completion feedback from suggestion refresh errors. Show the linked task in session history and make save/discard outcomes clear. |
| Profile | Group appearance, planning defaults and account actions separately. Explain which preferences are applied automatically. Provide avatar preview or remove the unused preview expectation. Keep destructive account actions visually separated. |

## Cross-page workflow checks still needed

- With an isolated test database, register a disposable account, sign in, reload, and sign out. Google sign-in requires a configured client.
- Capture a thought, edit and convert it, then verify the task appears in Tasks and the appropriate planner after reload.
- Create, edit, complete, reopen, archive and delete a task. Verify stage filters, pagination and summaries with more than 100 tasks.
- Schedule and move tasks across day and week boundaries. Verify recovery, time blocks and timezone behavior with different profile and browser timezones.
- Start, pause, resume, end, save and discard focus sessions. Reload during a session and verify history after saving.
- Save profile preferences and verify their effects on dates, appearance and recommendations. Use disposable accounts for password and account lifecycle checks.
- Test desktop, mobile, keyboard navigation, dialogs, dark mode and failed requests in a running browser.

## Relationships and priorities

Brain Dump conversion creates a task. Tasks supplies the records used by Overview, Daily Planner, Weekly Planner and Focus. Focus can complete a linked task and separately save a session. Planner movement changes task dates, while time blocks have their own records. Profile settings influence appearance and date calculations.

Prioritize persistence feedback, date consistency and task scheduling semantics. Then address missing controls for existing time blocks and recurrence generation. Review unused settings and API methods against the intended product scope before removing them.

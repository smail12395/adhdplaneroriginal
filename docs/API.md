# API overview

All authenticated endpoints require `Authorization: Bearer <access-token>`.

## Authentication

- `POST /api/v1/auth/register`
- `POST /api/v1/auth/login`
- `POST /api/v1/auth/refresh`
- `POST /api/v1/auth/logout`
- `POST /api/v1/auth/logout-all`
- `GET /api/v1/auth/me`
- `POST /api/v1/auth/google`
- `GET /api/v1/auth/google/start`
- `GET /api/v1/auth/google/callback`
- `GET /api/v1/auth/google/config`

### Token model

- **Access token**: short-lived JWT (default `15m`, `ACCESS_TOKEN_EXPIRES_IN`).
  Returned in the JSON body of login/register/refresh/Google responses and
  attached to protected requests as `Authorization: Bearer <access-token>`.
  Never persisted to localStorage/sessionStorage; kept in frontend memory only.
- **Refresh token**: long-lived JWT (default `7d`, `REFRESH_TOKEN_EXPIRES_IN`)
  stored as a hash in the database with rotation. On every refresh the old
  token is revoked and a new one issued; presenting a revoked token is treated
  as theft and revokes all of the user's sessions.

### Browser clients

The refresh token is set by the backend as an `HttpOnly` cookie
(`refreshToken`, path `/api/v1/auth`, `Max-Age` matching
`REFRESH_TOKEN_EXPIRES_IN`, `Secure` and `SameSite=None` in production). It is
**never** returned in the JSON body to browsers and is never readable by
frontend JavaScript, which protects against XSS token theft. Automatic session
restoration (page reload, browser close/reopen) calls `POST /api/v1/auth/refresh`
with `credentials: include` so the cookie is sent. A CSRF token cookie
(`csrfToken`) is also set; browser mutations require the `X-CSRF-Token` header
read from that cookie.

Login/register/refresh responses to browsers contain `user` and `accessToken`
only — no `refreshToken`.

### Native clients (Windows .exe, Android .apk)

Native clients cannot rely on browser cookies. Send `X-Client-Type: native`
with authentication requests and present the refresh token in the
`Authorization: Bearer <refresh-token>` header or request body to
`POST /api/v1/auth/refresh`. The response then includes `refreshToken` in the
JSON body, which the client must store in platform-protected storage (Windows
Credential Manager / DPAPI, Android EncryptedSharedPreferences or Keystore) and
never in plain-text app preferences. The same endpoints, JWT format, rotation,
revocation, and error contract apply to all clients.

### Logout and revocation

- `POST /api/v1/auth/logout` revokes the presented refresh token and clears
  the refresh/CSRF cookies.
- `POST /api/v1/auth/logout-all` (authenticated) revokes all of the user's
  sessions.

### CORS and credentials

The backend accepts `credentials: true` requests from origins listed in
`CLIENT_ORIGIN`. Set `CLIENT_ORIGIN` (and `FRONTEND_URL`) to the production
frontend origin; cookies use `SameSite=None; Secure` in production, which works
for both same-origin and cross-origin deployments.

## Profile

- `GET /api/v1/users/me`
- `PATCH /api/v1/users/me`
- `PATCH /api/v1/users/me/preferences`
- `PATCH /api/v1/users/me/password`
- `DELETE /api/v1/users/me`

## Tasks and planner

- `GET /api/v1/tasks`
- `POST /api/v1/tasks`
- `GET /api/v1/tasks/:id`
- `PATCH /api/v1/tasks/:id`
- `DELETE /api/v1/tasks/:id`
- `POST /api/v1/tasks/:id/skip`
- `POST /api/v1/tasks/:id/reschedule`
- `POST /api/v1/tasks/recurring/generate`
- `GET /api/v1/tasks/suggestions?energyLevel=low&availableMinutes=30`

Suggestions return up to three task objects with a numeric `score`.
Task create and patch accept `energyRequired` with `low`, `medium`, or
`high`. The default is `medium`.

`GET /api/v1/tasks` supports `search`, `status`, `priority`, `category`,
`dueFrom`, `dueTo`, `sort`, `page`, `limit`, and `includeMeta=true`.
When `includeMeta=true`, the response includes `data` and pagination metadata:

```json
{
  "data": [],
  "meta": {
    "total": 0,
    "page": 1,
    "limit": 20,
    "totalPages": 0
  }
}
```
- `GET /api/v1/planner/today`
- `GET /api/v1/planner/week`
- `GET /api/v1/planner/recovery`

## Brain Dump inbox

- `GET /api/v1/inbox`
- `POST /api/v1/inbox`
- `PATCH /api/v1/inbox/:id`
- `DELETE /api/v1/inbox/:id`
- `POST /api/v1/inbox/:id/convert`

Inbox items support `search`, `status`, `limit`, and `page` query parameters.
Conversion creates a user-owned task and marks the inbox item processed.
The conversion body may include `energyRequired` with the same values.

## Focus sessions

### GET /api/v1/focus-sessions?limit=20

Returns `{ "data": [...] }` sorted newest first. Limit is an integer
from 1 to 100 and defaults to 20. Results belong to the current user.

### POST /api/v1/focus-sessions

Records a finished or stopped session. Example body

```json
{
  "taskId": null,
  "startedAt": "2026-12-27T10:00:00.000Z",
  "endedAt": "2026-12-27T10:25:00.000Z",
  "durationSeconds": 1500,
  "outcome": "completed"
}
```

`taskId` is optional and must refer to an owned task when supplied.
Timestamps are ISO UTC strings. End must be at or after start.
`durationSeconds` is active time excluding pauses, from 1 to 86400.
`outcome` is `completed` or `stopped`. Success returns HTTP 201 and
`{ "data": { ...session } }`. Validation failures return HTTP 400.
Timers run on the client and are saved explicitly after ending. A native
client can implement the same timer with its platform clock and use these
endpoints for history. A session does not automatically complete its task.

## Client integration

The HTTP API is independent of the web UI. Windows and Android clients can
use the deployed API origin plus `/api/v1`, JSON bodies, and the Bearer
access token returned by login. Use the existing refresh endpoint when
the access token expires. The browser client receives its refresh token in an
`HttpOnly` cookie; native clients opt in with `X-Client-Type: native` and
receive the refresh token in the JSON body for storage in platform-protected
storage. Use ISO timestamps for instants and the user's IANA timezone for local
calendar display. Preserve the version prefix when adding clients.

## Time blocks

- `GET /api/v1/time-blocks?from=<ISO>&to=<ISO>`
- `POST /api/v1/time-blocks`
- `PATCH /api/v1/time-blocks/:id`
- `DELETE /api/v1/time-blocks/:id`

Time blocks require `startAt < endAt`. Overlapping blocks return HTTP 409.
When `taskId` is supplied, it must belong to the authenticated user.

## Recurrence

Recurring task templates use `recurrence.frequency`, `interval`, `weekdays`,
`startDate`, and optional `endDate`. `POST /tasks/recurring/generate` accepts
`from` and `to` ISO timestamps and uses the authenticated user's timezone.
Occurrence generation is idempotent through a unique user/series/date key.

Use `PATCH /api/v1/tasks/:id?scope=series` to edit a recurring series or
`scope=occurrence` for one occurrence.

All personal resources are scoped by the authenticated user. Browser cookie
authentication uses a CSRF token header (`X-CSRF-Token`) for mutations.

## Request IDs and errors

Clients may send `X-Request-ID`; otherwise the server creates one and returns
it in `X-Request-ID` and the JSON response. Error responses use:

```json
{
  "error": "Validation failed",
  "code": "VALIDATION_ERROR",
  "details": [{ "path": "title", "message": "..." }],
  "requestId": "..."
}
```

Do not log passwords, access tokens, refresh tokens, cookies, or secrets.

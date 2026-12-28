# Timezone behavior

The frontend detects the device timezone with
`Intl.DateTimeFormat().resolvedOptions().timeZone`. It synchronizes the value
with `PATCH /api/v1/users/me/preferences` only when it differs from the saved
timezone.

The backend validates IANA timezone identifiers with `Intl.DateTimeFormat`.
MongoDB stores timestamps in UTC. The shared `packages/core` timezone utilities
convert a user's local day or week into UTC boundaries before querying tasks.

The planner endpoints use the authenticated user's `timeZone`:

- `GET /api/v1/planner/today`
- `GET /api/v1/planner/week`

The first day of a week is read from
`preferences.firstDayOfWeek`. Users can change timezone, locale, time format,
and planning preferences on the Profile page.

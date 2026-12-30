# Daily notifications

## Storage and generation

The Notification collection stores the recipient, optional task reference, type,
title, message, local date, read time and timestamps. User preferences default
to enabled, including older accounts without the preference. Turning the
preference off preserves existing records.

Authenticated initialization requests a daily sync. The service calculates
the user's local day with the shared timezone utilities and selects scheduled
tasks overlapping that day. Completed and archived tasks are excluded.
Task creation, updates and rescheduling also generate reminders for eligible
tasks. Series changes run a daily sync. If reminder generation fails after a
task has been saved, the task remains saved and a later daily sync can recover
the reminder.

An indexed lookup skips existing daily records. Unordered bulk upserts use
`$setOnInsert` and the unique user/task/localDate/type index. Concurrent
duplicate-key races are handled using the bulk result. Mongoose initialization
is awaited before the first write. Ensure index creation is available during
deployment and the unique index exists in the target database.

## API

All routes use the existing authenticated session.

| Method | Path under /api/v1/notifications | Result |
| --- | --- | --- |
| POST | /sync-daily | Number of newly created reminders |
| GET | / | Unread reminders, newest first, with page and limit parameters |
| GET | /unread-count | Unread count |
| PATCH | /read | Marks the supplied IDs read using readAt |
| PATCH | /preferences | Updates the notifications boolean |

Unread queries join the current task and omit completed, archived and deleted
tasks. The bell sits immediately after the workspace breadcrumb. It displays
reminders, marks displayed IDs read, refreshes the indicator and supports
loading, retry and empty states. Additional pages load on request.

## Deployment and future delivery

The implementation uses user-scoped indexed queries and bulk writes without
background processes or polling. Initialization runs once per authenticated
session and again when notifications are enabled. The task-change path
refreshes the count. Existing task scheduling indexes are supplemented by a
user/scheduledStart index.

Generation, storage, retrieval, read status and in-app delivery are separate
service operations. Channel identifiers include in_app and email. Email is not
sent. A future email provider can consume generated events through an outbox
with its own delivery state, templates and retries.

## Verification

- Backend test suite passed, including notification defaults, disabled
  preferences, eligibility, local dates, daylight saving, repeated and
  simultaneous synchronization with simulated storage, later scheduling,
  index definitions and bulk operation construction.
- Frontend test suite passed, including initialization deduplication,
  disabled preferences, failure and retry handling.
- Production frontend build passed.
- In the local browser, opening the bell displayed two existing reminders.
  The indicator cleared and reopening showed the empty state. Layout was
  inspected at 390, 900 and 1440 pixel viewport widths, and in light and dark
  themes. The theme preview was restored without saving profile changes.
- Concurrent writes were simulated in unit tests. A separate multi-request
  MongoDB concurrency load test was not run.

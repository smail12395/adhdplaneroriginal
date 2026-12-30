# Task colors and current-time indicator

## Data and behavior

Tasks now store an optional six-digit HEX color in MongoDB. The model supplies a random default and validates the format. The shared create/update schemas validate and normalize colors to lowercase. Task retrieval adds a deterministic color for legacy documents using a hash of the task ID and a fixed pastel palette. This fallback requires no database migration. Recurring occurrences inherit the series color.

The task form generates a pastel HSL color when it mounts. The color remains in form state through edits, and the color picker lets users change it. Editing a task starts with its existing color.

The shared paint function converts HEX to HSL, retains the hue and reduces lightness for the border. It limits saturation and lightness for extreme custom colors, and uses a darker background in the dark theme. Text is black or white based on relative luminance. All views use the same derived colors.

The timeline computes local hours, minutes and seconds using the configured IANA timezone. It positions the line on today's day block using the timeline's pixels per minute and refreshes the clock every 15 seconds. The pill uses the 12-hour or 24-hour setting. The line sits above task cards and does not intercept pointer events. Existing Today scrolling continues to use the line as its target.

## Files changed

- Backend model, repository and recurrence handling in `backend/src/models/Task.js`, `backend/src/repositories/taskRepository.js`, and `backend/src/services/taskService.js`.
- Shared color algorithms, validation, exports and tests in `packages/core/src/tasks/taskColor.js`, `taskColor.test.js`, `schemas/taskSchema.js`, and `index.js`.
- Frontend color and clock helpers and clock tests in `frontend/src/lib/taskPaint.js`, `timelineClock.js`, and `timelineClock.test.js`.
- Task forms, lists and calendar rendering in `frontend/src/components/TaskForm.jsx`, `TaskList.jsx`, and `calendar/{CalendarTaskCard,MonthView,TaskEditorModal,Timeline}.jsx`.
- Additional task displays in `frontend/src/pages/{DailyPlanner,Dashboard,Focus}.jsx`, styles in `frontend/src/styles.css`, and test commands in `frontend/package.json`.

## Verification

- Backend suite passed 21 tests. Frontend test command passed 8 tests including shared color tests. Production build passed.
- Browser checks covered opening the task editor from Tasks, Daily Planner, Weekly Planner and Calendar, stable form color, saved color after refresh, edit color, and matching weekly and month card styles.
- Browser checks covered the line disappearing on a previous week, returning on Today, dark-theme card colors, 12/24-hour settings, and timezone conversion. Original profile settings were restored.
- A temporary browser harness checked Calendar, Weekly Planner and Daily Planner at 320, 768 and 1024 pixels, plus Calendar at 1440 pixels. The pill stayed inside the frame and the line had a stacking level of 30. The harness was removed afterward.
- Unit tests cover deterministic legacy fallback, color validation, derived edges, and timezone and midnight formatting. Manual drag, resize and overlapping-task interactions were not exhaustively exercised.
- Two clearly named color verification tasks were created in the supplied test account and remain there.

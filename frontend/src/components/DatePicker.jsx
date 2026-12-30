import {
  getLocalDateKey,
  getTimeZoneParts,
  zonedDateTimeToUtc
} from "@adhd-planner/core";
import { currentDate } from "../lib/serverClock.js";
import { useServerClock } from "../hooks/useServerClock.js";

function addDateKey(dateKey, days) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

function dateKeyFromValue(value, timeZone) {
  if (!value) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  try {
    return getLocalDateKey(value, timeZone);
  } catch {
    return "";
  }
}

function formatDateKey(dateKey, locale) {
  if (!dateKey) return "";
  const date = new Date(`${dateKey}T12:00:00Z`);
  if (!Number.isFinite(date.getTime())) return "";
  return new Intl.DateTimeFormat(locale || undefined, {
    timeZone: "UTC",
    dateStyle: "full"
  }).format(date);
}

export function dateKeyToUtc(dateKey, timeZone, hour = 12, minute = 0) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return zonedDateTimeToUtc(
    { year, month, day, hour, minute },
    timeZone
  );
}

export function DatePicker({
  label,
  value,
  onChange,
  timeZone = "UTC",
  locale = "en-US",
  includeTime = false,
  error,
  help,
  allowClear = true
}) {
  useServerClock();
  const dateKey = dateKeyFromValue(value, timeZone);
  let timeValue = "12:00";
  if (includeTime && value) {
    try {
      const parts = getTimeZoneParts(value, timeZone);
      timeValue = `${String(parts.hour).padStart(2, "0")}:${String(parts.minute).padStart(2, "0")}`;
    } catch {
      timeValue = "12:00";
    }
  }

  function emit(date, time = timeValue) {
    if (!date) {
      onChange("");
      return;
    }
    if (!includeTime) {
      onChange(date);
      return;
    }
    const [hour, minute] = time.split(":").map(Number);
    const utc = dateKeyToUtc(date, timeZone, hour, minute);
    onChange(utc.toISOString());
  }

  const todayKey = getLocalDateKey(currentDate(), timeZone);

  return (
    <div className="date-picker-field">
      {label && <label className="field-label">{label}</label>}
      <div className="date-picker-control">
        <input
          className={`input ${error ? "invalid" : ""}`}
          type="date"
          value={dateKey}
          onChange={(event) => emit(event.target.value)}
          aria-label={label || "Date"}
          aria-invalid={Boolean(error)}
        />
        {includeTime && (
          <input
            className={`input ${error ? "invalid" : ""}`}
            type="time"
            value={timeValue}
            onChange={(event) => emit(dateKey, event.target.value)}
            aria-label={`${label || "Date"} time`}
          />
        )}
      </div>
      {dateKey && <div className="date-picker-preview">{formatDateKey(dateKey, locale)}</div>}
      <div className="date-shortcuts">
        <button type="button" onClick={() => emit(todayKey)}>Today</button>
        <button type="button" onClick={() => emit(addDateKey(todayKey, 1))}>Tomorrow</button>
        <button type="button" onClick={() => emit(addDateKey(todayKey, 7))}>Next Week</button>
        {allowClear && dateKey && (
          <button type="button" onClick={() => onChange("")}>Clear</button>
        )}
      </div>
      {help && <small className="field-help">{help}</small>}
      {error && <span className="error">{error}</span>}
    </div>
  );
}

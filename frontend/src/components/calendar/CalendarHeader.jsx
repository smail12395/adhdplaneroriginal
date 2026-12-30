import {
  ChevronLeft,
  ChevronRight,
  Plus,
  CalendarDays,
  List,
  Sun,
  Monitor
} from "lucide-react";
import { formatMonthLabel, addDays, utcDateForKey } from "../../lib/calendarUtils.js";
import { localWeekStart } from "@adhd-planner/core";

const VIEWS = [
  { value: "month", label: "Month", Icon: CalendarDays },
  { value: "week", label: "Week", Icon: List },
  { value: "day", label: "Day", Icon: Sun }
];

export function CalendarHeader({
  view,
  dateKey,
  timeZone,
  firstDayOfWeek = 1,
  onViewChange,
  onNavigate,
  onToday,
  onAddTask,
  onAddExisting,
  locale = "en-US",
  showViewSelector = true
}) {
  const [year, month] = dateKey.split("-").map(Number);
  const label =
    view === "month"
      ? formatMonthLabel(year, month, locale)
      : view === "week"
      ? `${formatWeekLabel(dateKey, locale, firstDayOfWeek)}`
      : formatDayLabel(dateKey, locale);

  return (
    <header className="calendar-header" style={{
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
      marginBottom: 14,
      flexWrap: "wrap"
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <button className="icon-button" onClick={() => onNavigate(-1)} aria-label="Previous">
          <ChevronLeft size={16} />
        </button>
        <button
          className="primary-button"
          style={{ fontSize: 11, padding: "6px 10px" }}
          onClick={onToday}
        >
          Today
        </button>
        <button className="icon-button" onClick={() => onNavigate(1)} aria-label="Next">
          <ChevronRight size={16} />
        </button>
      </div>

      {showViewSelector && (
        <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
        <span
          style={{
            fontFamily: "'Playfair Display', serif",
            fontSize: 20,
            fontWeight: 500,
            color: "#3c4238",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
            minWidth: 0
          }}
        >
          {label}
        </span>
        <div
          style={{
            display: "flex",
            border: "1px solid #e9ebe3",
            borderRadius: 8,
            background: "#fff"
          }}
        >
          {VIEWS.map((v) => {
            const active = view === v.value;
            return (
              <button
                key={v.value}
                type="button"
                className={active ? "choice selected" : "choice"}
                onClick={() => onViewChange(v.value)}
                style={{ fontSize: 9.5, padding: "6px 10px", flex: 1 }}
              >
                <v.Icon size={12} strokeWidth={1.6} />
                <span style={{ marginLeft: 4, fontSize: 9.5 }}>{v.label}</span>
              </button>
            );
          })}
          </div>
        </div>
      )}
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <button className="secondary-button" onClick={onAddExisting} style={{ fontSize: 10, padding: "6px 11px" }}>
          <List size={14} style={{ marginRight: 5 }} />
          Add existing
        </button>
        <button className="primary-button" onClick={onAddTask} style={{ fontSize: 10, padding: "6px 12px" }}>
          <Plus size={14} style={{ marginRight: 5 }} />
          New task
        </button>
      </div>
    </header>
  );
}

function formatWeekLabel(dateKey, locale, firstDayOfWeek) {
  const first = localWeekStart(dateKey, firstDayOfWeek);
  const start = utcDateForKey(first);
  const end = utcDateForKey(addDays(first, 6));
  const fmt = (d) => new Intl.DateTimeFormat(locale || undefined, { timeZone: "UTC", month: "short", day: "numeric" }).format(d);
  return `${fmt(start)} - ${fmt(end)}`;
}

function formatDayLabel(dateKey, locale) {
  const date = new Date(`${dateKey}T12:00:00Z`);
  return new Intl.DateTimeFormat(locale || undefined, {
    timeZone: "UTC",
    weekday: "long",
    month: "long",
    day: "numeric"
  }).format(date);
}

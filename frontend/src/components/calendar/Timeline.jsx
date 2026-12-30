import { useEffect, useState, useRef, useMemo } from "react";
import { useAuthStore } from "../../store/authStore.js";
import {
  formatTime,
  taskDurationMinutes,
  minutesOfDay,
  todayKey,
  DEFAULT_START_HOUR,
  formatDayHeader,
  splitTaskIntoDays,
  calculateOverlapColumns,
  getTaskColumnWidth,
  getTaskColumnLeft,
  utcForLocal
} from "../../lib/calendarUtils.js";
import { CalendarTaskCard } from "./CalendarTaskCard.jsx";

const HOUR_HEIGHT_DESKTOP = 56;
const HOUR_HEIGHT_MOBILE = 40;

export function Timeline({
  dateKeys,
  tasks,
  timeZone,
  timeFormat,
  locale,
  onSlotClick,
  onDragStart,
  onDragMove,
  dragging,
  dragTarget,
  onEdit,
  onToggle,
  onDelete,
  onResizeEnd,
  selectedDate
}) {
  const user = useAuthStore((state) => state.user);
  const accent = user?.preferences?.accentColor || "#71886d";
  const [hourHeight, setHourHeight] = useState(
    window.innerWidth < 650 ? HOUR_HEIGHT_MOBILE : HOUR_HEIGHT_DESKTOP
  );
  const [nowMinutes, setNowMinutes] = useState(() => {
    const now = new Date();
    const parts = now.toLocaleString("en-US", { timeZone, hour12: false });
    return null;
  });
  const scaleRef = useRef(hourHeight / 60);

  useEffect(() => {
    setHourHeight(window.innerWidth < 650 ? HOUR_HEIGHT_MOBILE : HOUR_HEIGHT_DESKTOP);
    scaleRef.current = hourHeight / 60;

    const interval = setInterval(() => {
      setNowMinutes(currentMinutesInZone(timeZone));
    }, 60_000);
    setNowMinutes(currentMinutesInZone(timeZone));
    return () => clearInterval(interval);
  }, [timeZone]);

  const scale = scaleRef.current;
  const dayHeight = 24 * hourHeight;
  const today = todayKey(timeZone);

  const daySegments = useMemo(() => {
    const byDate = new Map();
    for (const dateKey of dateKeys) {
      const dayTasks = [];
      for (const task of tasks) {
        if (!task.scheduledStart || !task.scheduledEnd) continue;
        const segments = splitTaskIntoDays(task, timeZone);
        if (!segments) continue;
        for (const seg of segments) {
          if (seg._segment.dateKey === dateKey) {
            dayTasks.push(seg);
          }
        }
      }
      const columns = calculateOverlapColumns(dayTasks, timeZone);
      byDate.set(dateKey, columns);
    }
    return byDate;
  }, [tasks, dateKeys, timeZone]);

  return (
    <div className="timeline-wrap" style={{ position: "relative", display: "flex", gap: 0 }}>
      <div className="time-ruler" style={{ flexShrink: 0, width: 56, borderRight: "1px solid var(--accent-soft)", background: "#fff" }}>
        {Array.from({ length: 24 }, (_, hour) => (
          <div
            key={hour}
            className="ruler-row"
            style={{
              height: hourHeight,
              borderBottom: "1px solid #f0f0eb",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 9,
              color: "#92958a"
            }}
          >
            {String(hour).padStart(2, "0")}:00
          </div>
        ))}
      </div>

      {dateKeys.map((dateKey) => {
        const isToday = dateKey === today;
        const dayTasks = daySegments.get(dateKey) || [];
        return (
          <div
            key={dateKey}
            className="day-column"
            style={{
              position: "relative",
              flex: 1,
              minWidth: 0,
              height: dayHeight,
              borderRight: "1px solid #f0f0eb",
              background: isToday ? "rgba(var(--accent-rgb), 0.03)" : "#fff",
              borderLeft: "1px solid #f0f0eb",
              display: "flex",
              flexDirection: "column"
            }}
            onPointerOver={onPointerOver}
            onPointerMove={onPointerMove}
            onPointerLeave={onPointerLeave}
            onClick={handleColumnClick}
            data-key={dateKey}
          >
            <div className="day-header" style={{
              padding: "6px 4px",
              fontSize: 9,
              fontWeight: 700,
              color: isToday ? "var(--accent)" : "#92958a",
              textAlign: "center",
              borderBottom: "1px solid #f0f0eb",
              background: isToday ? "rgba(var(--accent-rgb), 0.08)" : "#f7f7f4",
              flexShrink: 0
            }}>
              {formatDayHeader(dateKey, locale, timeZone)}
            </div>
            <div className="day-body" style={{ flex: 1, position: "relative", minHeight: 0 }}>
              <div className="hour-grid" style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
                {Array.from({ length: 24 }, (_, hour) => (
                  <div
                    key={hour}
                    style={{
                      position: "absolute",
                      top: hour * hourHeight,
                      left: 0,
                      right: 0,
                      height: 1,
                      borderBottom: "1px solid #f0f0eb"
                    }}
                  />
                ))}
                {isToday && nowMinutes != null && (
                  <>
                    <div
                      className="now-line"
                      style={{
                        position: "absolute",
                        left: 0,
                        right: 0,
                        top: nowMinutes * scale,
                        height: 2,
                        background: accent,
                        zIndex: 5,
                        boxShadow: `0 0 8px ${accent}`
                      }}
                    />
                    <div
                      className="now-label"
                      style={{
                        position: "absolute",
                        left: 6,
                        top: nowMinutes * scale - 16,
                        fontSize: 9,
                        color: accent,
                        fontWeight: 700,
                        background: "#fff",
                        padding: "1px 6px",
                        borderRadius: 8,
                        border: `1px solid ${accent}`,
                        zIndex: 6,
                        whiteSpace: "nowrap",
                        boxShadow: "0 2px 6px rgba(31,35,29,0.1)"
                      }}
                    >
                      Now
                    </div>
                  </>
                )}
              </div>

              {dayTasks.map((task) => {
                const seg = task._segment;
                if (!seg) return null;
                const segStart = new Date(seg.segmentStart);
                const segEnd = new Date(seg.segmentEnd);
                const top = minutesOfDay(segStart.toISOString(), timeZone) * scale;
                const height = Math.max((segEnd.getTime() - segStart.getTime()) / 60_000 * scale, 28);
                const columnLeft = getTaskColumnLeft(task._overlapColumn ?? 0, task._overlapTotalColumns ?? 1);
                const columnWidth = getTaskColumnWidth(task._overlapTotalColumns ?? 1);

                return (
                  <CalendarTaskCard
                    key={`${task._id}-${seg.dateKey}`}
                    task={task}
                    top={top}
                    height={height}
                    dateKey={seg.dateKey}
                    columnIndex={task._overlapColumn ?? 0}
                    totalColumns={task._overlapTotalColumns ?? 1}
                    columnLeft={columnLeft}
                    columnWidth={columnWidth}
                    onDragStart={onDragStart}
                    onEdit={onEdit}
                    onToggle={onToggle}
                    onDelete={onDelete}
                    onResizeEnd={onResizeEnd}
                    timeZone={timeZone}
                    timeFormat={timeFormat}
                    selected={dateKey === selectedDate}
                    isSegment={Boolean(seg.isFirst === false || seg.isLast === false || seg.isMiddle === true)}
                    segmentInfo={seg}
                  />
                );
              })}

              <div className="drop-zone" style={{ position: "absolute", inset: 0, pointerEvents: "none" }} />
            </div>
          </div>
        );
      })}
    </div>
  );

  function currentMinutesInZone(zone) {
    try {
      const parts = new Date().toLocaleString("en-US", {
        timeZone: zone,
        hour12: false,
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
      });
      const [time] = parts.split(", ");
      const [h, m] = time.split(":").map(Number);
      return h * 60 + m;
    } catch {
      return null;
    }
  }

  function onPointerOver(event) {
    if (!dragging) return;
    const target = minutesFromEvent(event);
    if (target == null) return;
    onDragMove({ dateKey: event.currentTarget.dataset.key, minutes: target });
  }

  function onPointerMove(event) {
    if (!dragging) return;
    const target = minutesFromEvent(event);
    if (target == null) return;
    onDragMove({ dateKey: event.currentTarget.dataset.key, minutes: target });
  }

  function onPointerLeave() {
    if (!dragging) return;
    onDragMove(null);
  }

  function handleColumnClick(event) {
    if (event.target.closest(".calendar-task-card, [data-action]")) return;
    const target = minutesFromEvent(event);
    if (target == null) return;
    onSlotClick({ dateKey: event.currentTarget.dataset.key, minutes: target });
  }

  function minutesFromEvent(event) {
    const el = event.currentTarget;
    const rect = el.getBoundingClientRect();
    const offsetY = event.clientY - rect.top;
    if (offsetY < 0 || offsetY > rect.height) return null;
    return Math.floor(offsetY / scale);
  }
}

import { useEffect, useState, useMemo } from "react";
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
import { CalendarDays } from "lucide-react";
import { timelineClock } from "../../lib/timelineClock.js";
import { DragPreview } from "./DragPreview.jsx";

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
  dragPoint,
  onEdit,
  onToggle,
  onDelete,
  onResizeEnd,
  selectedDate,
  showTodayButton = true,
  onTodayClick
}) {
  const [hourHeight, setHourHeight] = useState(
    window.innerWidth < 650 ? HOUR_HEIGHT_MOBILE : HOUR_HEIGHT_DESKTOP
  );
  const [now, setNow] = useState(() => new Date());
  const clock = timelineClock(now, timeZone, timeFormat);


  useEffect(() => {
    const query = window.matchMedia("(max-width: 649px)");
    const resize = () => setHourHeight(query.matches ? HOUR_HEIGHT_MOBILE : HOUR_HEIGHT_DESKTOP);
    resize();
    query.addEventListener("change", resize);

    const interval = setInterval(() => {
      setNow(new Date());
    }, 15_000);
    setNow(new Date());
    return () => { clearInterval(interval); query.removeEventListener("change", resize); };
  }, [timeZone]);

  const scale = hourHeight / 60;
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

  return (
    <>
      <div className="timeline-wrap" style={{ position: "relative", display: "flex", flexDirection: "column", gap: 16 }}>
      {dateKeys.map((dateKey) => {
        const isToday = dateKey === today;
        const dayTasks = daySegments.get(dateKey) || [];
        return (
          <div key={dateKey} data-day={dateKey} className="day-block" style={{ display: "flex", flexDirection: "column", gap: 0 }}>
            <div className="day-heading" style={{ padding: "8px 12px", fontSize: 14, fontWeight: 700, color: isToday ? "var(--accent)" : "#34372f", background: isToday ? "rgba(var(--accent-rgb),0.08)" : "#f7f7f4", borderBottom: "1px solid #eeeee8" }}>
              {formatDayHeader(dateKey, locale, timeZone)}
            </div>
            <div style={{ display: "flex", gap: 0 }}>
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
                    {timeFormat === "12h"
                      ? `${hour % 12 || 12}:00 ${hour < 12 ? "AM" : "PM"}`
                      : `${String(hour).padStart(2, "0")}:00`}
                  </div>
                ))}
              </div>
              <div
                className="day-column"
                style={{
                  position: "relative",
                  flex: 1,
                  minWidth: 0,
                  height: dayHeight,
                  borderRight: "1px solid #f0f0eb",
                  background: isToday ? "rgba(var(--accent-rgb), 0.03)" : "#fff",
                  borderLeft: "1px solid #f0f0eb"
                }}
                onClick={handleColumnClick}
                data-key={dateKey}
              >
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
                  {isToday && (
                    <div
                      className="now-line"
                      style={{
                        position: "absolute",
                        left: 0,
                        right: 0,
                        top: clock.minutes * scale
                      }}
                    >
                      <span className="now-marker" />
                      <span className="now-label">{clock.label}</span>
                    </div>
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
                      isBeingDragged={dragging?.taskId === task._id}
                    />
                  );
                })}

                <div className="drop-zone" style={{ position: "absolute", inset: 0, pointerEvents: "none" }} />
                {dragging && dragTarget?.dateKey === dateKey && (
                  <div className="calendar-drop-preview" style={{
                    top: dragTarget.minutes * scale,
                    height: Math.min((new Date(dragging.end) - new Date(dragging.start)) / 60000, 1440 - dragTarget.minutes) * scale
                  }} />
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
    <DragPreview dragging={dragging} point={dragPoint} tasks={tasks} />
    {showTodayButton && (
      <button
        className="today-float"
        type="button"
        onClick={onTodayClick}
        aria-label="Scroll to today"
      >
        <CalendarDays size={20} />
      </button>
    )}
    </>
  );
}

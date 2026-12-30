import { useEffect, useState, useMemo } from "react";
import {
  formatTime,
  taskDurationMinutes,
  minutesOfDay,
  getLocalDateKey,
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
import { DragPreview } from "./DragPreview.jsx";
import { currentDate } from "../../lib/serverClock.js";
import { useServerClock } from "../../hooks/useServerClock.js";
import { timelineDay, axisMinute, axisInstant, axisLabel } from "../../lib/timelineAxis.js";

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
  const clockVersion = useServerClock();
  const [now, setNow] = useState(currentDate);
  const days = useMemo(() => new Map(dateKeys.map(key => [key, timelineDay(key, timeZone)])), [dateKeys, timeZone]);


  useEffect(() => {
    const query = window.matchMedia("(max-width: 649px)");
    const resize = () => setHourHeight(query.matches ? HOUR_HEIGHT_MOBILE : HOUR_HEIGHT_DESKTOP);
    resize();
    query.addEventListener("change", resize);

    const interval = setInterval(() => {
      setNow(currentDate());
    }, 15_000);
    setNow(currentDate());
    return () => { clearInterval(interval); query.removeEventListener("change", resize); };
  }, [timeZone, clockVersion]);

  const scale = hourHeight / 60;
  const today = getLocalDateKey(now, timeZone);

  const daySegments = useMemo(() => {
    const byDate = new Map(dateKeys.map(key => [key, []]));
    for (const task of tasks) {
      if (!task.scheduledStart || !task.scheduledEnd) continue;
      for (const segment of splitTaskIntoDays(task, timeZone) || []) {
        byDate.get(segment._segment.dateKey)?.push(segment);
      }
    }
    for (const [key, items] of byDate) byDate.set(key, calculateOverlapColumns(items, timeZone));
    return byDate;
  }, [tasks, dateKeys, timeZone]);

  function handleColumnClick(event) {
    if (event.target.closest(".calendar-task-card, [data-action]")) return;
    const target = minutesFromEvent(event);
    if (target == null) return;
    const day = days.get(event.currentTarget.dataset.key);
    onSlotClick({ dateKey: event.currentTarget.dataset.key, minutes: target,
      startInstant: axisInstant(day, target).toISOString() });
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
        const day = days.get(dateKey);
        const ticks = Array.from({ length: Math.ceil(day.minutes / 60) }, (_, index) => index * 60);
        const dayHeight = day.minutes / 60 * hourHeight;
        const dayTasks = daySegments.get(dateKey) || [];
        return (
          <div key={dateKey} data-day={dateKey} className="day-block" style={{ display: "flex", flexDirection: "column", gap: 0 }}>
            <div className="day-heading" style={{ padding: "8px 12px", fontSize: 14, fontWeight: 700, color: isToday ? "var(--accent)" : "#34372f", background: isToday ? "rgba(var(--accent-rgb),0.08)" : "#f7f7f4", borderBottom: "1px solid #eeeee8" }}>
              {formatDayHeader(dateKey, locale, timeZone)}
            </div>
            <div style={{ display: "flex", gap: 0 }}>
              <div className="time-ruler" style={{ flexShrink: 0, width: day.minutes === 1440 ? 56 : 88, borderRight: "1px solid var(--accent-soft)", background: "#fff" }}>
                {ticks.map((minute) => (
                  <div
                    key={minute}
                    className="ruler-row"
                    style={{
                      height: Math.min(60, day.minutes - minute) / 60 * hourHeight,
                      borderBottom: "1px solid #f0f0eb",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 9,
                      color: "#92958a"
                    }}
                  >
                    {axisLabel(axisInstant(day, minute), timeZone, timeFormat, day.minutes !== 1440)}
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
                data-start-ms={day.startMs}
                data-day-minutes={day.minutes}
              >
                <div className="hour-grid" style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
                  {ticks.map((minute) => (
                    <div
                      key={minute}
                      style={{
                        position: "absolute",
                        top: minute / 60 * hourHeight,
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
                        top: axisMinute(now, day) * scale
                      }}
                    >
                      <span className="now-marker" />
                      <span className="now-label">{axisLabel(now, timeZone, timeFormat)}</span>
                    </div>
                  )}
                </div>

                {dayTasks.map((task) => {
                  const seg = task._segment;
                  if (!seg) return null;
                  const segStart = new Date(seg.segmentStart);
                  const segEnd = new Date(seg.segmentEnd);
                  const top = axisMinute(segStart, day) * scale;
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
                    top: (dragTarget.axisMinute ?? dragTarget.minutes) * scale,
                    height: Math.min((new Date(dragging.end) - new Date(dragging.start)) / 60000,
                      day.minutes - (dragTarget.axisMinute ?? dragTarget.minutes)) * scale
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

import { useState } from "react";
import { monthGrid, todayKey } from "../../lib/calendarUtils.js";

export function MonthView({
  dateKey,
  timeZone,
  timeFormat,
  tasksByDate,
  onDateSelect,
  onDragStart,
  onDragMove,
  onDragEnd,
  dragging,
  dragTarget,
  cancelDrag
}) {
  const today = todayKey(timeZone);
  const [year, month] = dateKey.split("-").map(Number);
  const { grid } = monthGrid(year, month, timeZone, 1);

  return (
    <div className="month-view" style={{ display: "grid", gap: 0, border: "1px solid #f0f0eb", borderRadius: 13, background: "#fff" }}>
      <div className="month-weekdays" style={{
        display: "grid",
        gridTemplateColumns: "repeat(7, 1fr)",
        borderBottom: "1px solid #f0f0eb",
        background: "#f7f7f4"
      }}>
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((label) => (
          <div
            key={label}
            style={{
              fontSize: 9,
              color: "#92958a",
              padding: 10,
              fontWeight: 700,
              textAlign: "center"
            }}
          >
            {label}
          </div>
        ))}
      </div>

      {grid.map((week, wi) => (
        <div key={wi} style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)" }}>
          {week.map((day) => (
            <DayCell
              key={day.key}
              day={day}
              today={today}
              timeZone={timeZone}
              timeFormat={timeFormat}
              tasks={tasksByDate.get(day.key) || []}
              onDateSelect={onDateSelect}
              onDragStart={onDragStart}
              onDragMove={dragging ? handleDayDragOver : undefined}
              onDragEnd={onDragEnd}
              cancelDrag={cancelDrag}
              dragging={dragging}
              dragTarget={dragTarget}
              isToday={day.today}
            />
          ))}
        </div>
      ))}
    </div>
  );

  function handleDayDragOver() {
    // handled per-cell via onPointerOver
  }
}

function DayCell({
  day,
  today,
  timeZone,
  timeFormat,
  tasks,
  onDateSelect,
  onDragStart,
  onDragMove,
  onDragEnd,
  cancelDrag,
  dragging,
  dragTarget,
  isToday
}) {
  const [hover, setHover] = useState(false);
  const isHighlighted = Boolean(dragTarget && dragTarget.dateKey === day.key);
  const dayTasks = tasks.filter((t) => t.scheduledStart);
  const visible = dayTasks.slice(0, 3);
  const more = dayTasks.length - 3;

  const style = {
    position: "relative",
    minHeight: 96,
    border: "1px solid #f0f0eb",
    borderBottom: "1px solid #f0f0eb",
    padding: 9,
    background: isToday ? "rgba(var(--accent-rgb), 0.10)" : "#fff",
    cursor: "pointer",
    transition: "background .12s ease, border-color .12s ease"
  };

  return (
    <div
      style={style}
      data-day={day.key}
      data-key={day.key}
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
      onPointerOver={(e) => {
        if (dragging && e.target.closest("[data-key]")) {
          onDragMove({ dateKey: day.key, minutes: 9 * 60 });
        }
      }}
      onPointerLeaveCapture={() => {
        if (dragging) onDragMove(null);
      }}
      onClick={() => onDateSelect(day.key)}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 6, marginBottom: 6 }}>
        <div
          style={{
            fontSize: 13,
            fontWeight: 700,
            color: isToday ? "var(--accent)" : "#34372f",
            paddingBottom: isToday ? 2 : 0,
            borderBottom: isToday ? `2px solid var(--accent)` : "none"
          }}
        >
          {day.date.getUTCDate()}
        </div>
        <div
          style={{
            fontSize: 8,
            color: "#92958a",
            fontWeight: 700,
            letterSpacing: 1
          }}
        >
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][day.date.getUTCDay()]}
        </div>
      </div>
      {visible.map((task) => (
        <div
          key={task._id}
          className="month-task"
          style={{
            fontSize: 9.5,
            padding: "3px 7px",
            borderRadius: 7,
            marginBottom: 4,
            background: task.status === "completed"
              ? "rgba(168, 174, 160, 0.15)"
              : `rgba(${categoryRgb(task.category)}, 0.14)`,
            color: task.status === "completed" ? "#9a9d90" : "#34372f",
            border: `1px solid ${categoryColor(task.category)}`,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
            cursor: "pointer",
            display: "block"
          }}
          onPointerDown={(e) => {
            e.stopPropagation();
            onDragStart(task);
          }}
          onClick={(e) => {
            e.stopPropagation();
            onDateSelect(day.key);
          }}
          title={task.title}
        >
          {task.title}
          {task.status === "completed" && <span style={{ fontSize: 8, opacity: 0.7, marginLeft: 6 }}>✓</span>}
        </div>
      ))}
      {more > 0 && (
        <div style={{ fontSize: 8.5, color: "#92958a", marginTop: 2 }}>
          +{more} more
        </div>
      )}
      {isHighlighted && (
        <div style={{ position: "absolute", inset: 0, border: "2px dashed var(--accent)", borderRadius: 8, pointerEvents: "none", zIndex: 0 }} />
      )}
    </div>
  );
}

function categoryColor(category) {
  const map = {
    work: "#6d7f9c",
    personal: "#8c6d9c",
    health: "#b06f64",
    errands: "#9b7a48"
  };
  return map[category] || "#71886d";
}

function categoryRgb(category) {
  const map = {
    work: "109,127,156",
    personal: "140,109,156",
    health: "176,111,100",
    errands: "155,122,72"
  };
  return map[category] || "113,136,109";
}

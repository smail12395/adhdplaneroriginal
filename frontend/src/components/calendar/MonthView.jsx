import { monthGrid } from "../../lib/calendarUtils.js";
import { taskPaintStyle } from "../../lib/taskPaint.js";
import { useTaskDragHandle } from "../../hooks/useTaskDragHandle.js";
import { DragPreview } from "./DragPreview.jsx";

export function MonthView({
  dateKey,
  timeZone,
  timeFormat,
  firstDayOfWeek = 1,
  tasksByDate,
  onDateSelect,
  onDragStart,
  onDragMove,
  onDragEnd,
  dragging,
  dragTarget,
  dragPoint,
  cancelDrag
}) {
  const [year, month] = dateKey.split("-").map(Number);
  const { grid } = monthGrid(year, month, timeZone, firstDayOfWeek);

  return (<>
    <div className="month-view" style={{ display: "grid", gap: 0, border: "1px solid #f0f0eb", borderRadius: 13, background: "#fff" }}>
      <div className="month-weekdays" style={{
        display: "grid",
        gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
        borderBottom: "1px solid #f0f0eb",
        background: "#f7f7f4"
      }}>
        {grid[0].map((day) => ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][day.date.getUTCDay()]).map((label) => (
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
        <div key={wi} style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))" }}>
          {week.map((day) => (
            <DayCell
              key={day.key}
              day={day}
              timeZone={timeZone}
              timeFormat={timeFormat}
              tasks={tasksByDate.get(day.key) || []}
              onDateSelect={onDateSelect}
              onDragStart={onDragStart}
              dragging={dragging}
              dragTarget={dragTarget}
              isToday={day.today}
            />
          ))}
        </div>
      ))}
    </div>
    <DragPreview dragging={dragging} point={dragPoint} tasks={[...tasksByDate.values()].flat()} />
  </>);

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
  const dragHandle = useTaskDragHandle(onDragStart);
  const isHighlighted = Boolean(dragTarget && dragTarget.dateKey === day.key);
  const dayTasks = tasks.filter((t) => t.scheduledStart);
  const visible = dayTasks.slice(0, 3);
  const more = dayTasks.length - 3;

  const style = {
    position: "relative",
    minWidth: 0,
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
      data-month-day={day.key}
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
          className="month-task task-painted"
          style={{
            fontSize: 9.5,
            padding: "3px 7px",
            borderRadius: 7,
            marginBottom: 4,
            ...taskPaintStyle(task),
            borderStyle: "solid",
            borderWidth: "1px 1px 1px 3px",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
            cursor: "grab",
            display: "block"
          }}
          onPointerDown={(e) => {
            e.stopPropagation();
            dragHandle.onPointerDown(e, task);
          }}
          onClick={(e) => {
            e.stopPropagation();
          }}
          onDoubleClick={(e) => { e.stopPropagation(); if (!dragHandle.wasDragged()) onDateSelect(day.key); }}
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
        <div className="month-drop-preview" />
      )}
    </div>
  );
}

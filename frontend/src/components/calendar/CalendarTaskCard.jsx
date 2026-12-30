import { useState, useRef } from "react";
import { useTaskDragHandle } from "../../hooks/useTaskDragHandle.js";
import { useNavigate } from "react-router-dom";
import {
  Play,
  Trash2,
  Pencil,
  CheckCircle2,
  CalendarDays
} from "lucide-react";
import {
  formatTime,
  taskDurationMinutes
} from "../../lib/calendarUtils.js";
import { taskPaintStyle } from "../../lib/taskPaint.js";
import { taskPaint } from "@adhd-planner/core";

export function CalendarTaskCard({
  task,
  top,
  height,
  dateKey,
  columnIndex,
  totalColumns,
  columnLeft,
  columnWidth,
  onDragStart,
  onEdit,
  onToggle,
  onDelete,
  onResizeEnd,
  timeZone,
  timeFormat,
  selected = false,
  isSegment = false,
  segmentInfo,
  isBeingDragged = false
}) {
  const navigate = useNavigate();
  const cardRef = useRef(null);
  const [resizeHeight, setResizeHeight] = useState(null);
  const [resizing, setResizing] = useState(false);

  const duration = taskDurationMinutes(task);
  const start = task.scheduledStart
    ? formatTime(task.scheduledStart, timeZone, timeFormat)
    : "";
  const end = task.scheduledEnd
    ? formatTime(task.scheduledEnd, timeZone, timeFormat)
    : "";
  const categoryColor = taskPaint(task).edge;
  const isComplete = task.status === "completed";
  const originalId = segmentInfo?.originalTaskId ?? task._id;

  const cardWidth = columnWidth ?? "100%";
  const cardLeft = columnLeft ?? "0%";
  const isMultiDay = isSegment || (task._segment && (task._segment.isMiddle || task._segment.isFirst || task._segment.isLast));

  const cardStyle = {
    position: "absolute",
    left: cardLeft,
    right: cardWidth === "100%" ? undefined : "auto",
    width: cardWidth,
    top: `${top}px`,
    height: `${Math.max(resizeHeight ?? height, 28)}px`,
    borderRadius: 10,
    ...taskPaintStyle(task),
    borderWidth: 1,
    borderStyle: "solid",
      cursor: isBeingDragged || resizing ? "grabbing" : "grab",
    overflow: "hidden",
    boxShadow:
      "0 2px 8px rgba(31, 35, 29, 0.08), 0 1px 2px rgba(31, 35, 29, 0.06)",
    transition: resizing || isBeingDragged ? "none" : "transform 0.12s ease, box-shadow 0.12s ease, border-color 0.12s ease",
    userSelect: "none",
    WebkitUserSelect: "none",
    borderLeftWidth: totalColumns > 1 ? 4 : 2
  };

  const dragHandle = useTaskDragHandle(onDragStart);

  function handleToggle(event) {
    event.stopPropagation();
    onToggle(originalId);
  }

  function handleEditClick(event) {
    event.stopPropagation();
    onEdit(task);
  }

  function handleDelete(event) {
    event.stopPropagation();
    if (!window.confirm("Delete this task?")) return;
    onDelete(originalId);
  }

  function handleFocus() {
    navigate(`/focus?task=${originalId}`);
  }

  function startResize(event, edge) {
    event.stopPropagation();
    event.preventDefault();
    const column = cardRef.current.closest(".day-column");
    if (!column) return;
    const rect = column.getBoundingClientRect();
    const dayMinutes = Number(column.dataset.dayMinutes) || 1440;
    const dayStart = Number(column.dataset.startMs);
    const scale = rect.height / dayMinutes;
    const startMin = (new Date(task.scheduledStart).getTime() - dayStart) / 60000;
    const endMin = (new Date(task.scheduledEnd).getTime() - dayStart) / 60000;
    setResizing(true);
    document.body.style.userSelect = "none";

    const onMove = (ev) => {
      const offsetY = ev.clientY - rect.top;
      const minutes = Math.round(offsetY / scale);
      if (edge === "top") {
        const newStart = Math.min(Math.max(minutes, 0), endMin - 15);
        setResizeHeight((endMin - newStart) * scale);
      } else {
        const newEnd = Math.min(dayMinutes, Math.max(minutes, startMin + 15));
        setResizeHeight((newEnd - startMin) * scale);
      }
    };

    const onUp = (ev) => {
      const suppressClick = e => { e.preventDefault(); e.stopImmediatePropagation(); };
      window.addEventListener("click", suppressClick, true);
      setTimeout(() => window.removeEventListener("click", suppressClick, true), 250);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      setResizing(false);
      setResizeHeight(null);
      document.body.style.userSelect = "";
      const offsetY = ev.clientY - rect.top;
      const minutes = Math.round(offsetY / scale);

      if (edge === "top") {
        const newStartMin = Math.min(Math.max(minutes, 0), endMin - 15);
        const newStart = new Date(dayStart + newStartMin * 60000);
        if (newStart <= new Date(task.scheduledEnd)) {
          onResizeEnd(originalId, { scheduledStart: newStart.toISOString() });
        }
      } else {
        const newEndMin = Math.min(dayMinutes, Math.max(minutes, startMin + 15));
        const newEnd = new Date(dayStart + newEndMin * 60000);
        if (newEnd > new Date(task.scheduledStart)) {
          onResizeEnd(originalId, { scheduledEnd: newEnd.toISOString() });
        }
      }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp, { once: true });
  }

  return (
    <div
      ref={cardRef}
      style={cardStyle}
      className={`calendar-task-card task-painted ${isBeingDragged ? "being-dragged" : ""} ${isMultiDay ? "multi-day-segment" : ""}`}
      data-task={originalId}
      onPointerDown={e => dragHandle.onPointerDown(e, task, {
        segmentStart: segmentInfo?.segmentStart,
        segmentMinute: segmentInfo?.segmentStart ? minutesOfDay(segmentInfo.segmentStart, timeZone) : 0
      })}
      onDoubleClick={e => {
        if (!e.target.closest("[data-action], .resize-handle") && !dragHandle.wasDragged()) onEdit(task);
      }}
      onPointerEnter={(e) => {
        if (resizing || isBeingDragged) return;
        e.currentTarget.style.transform = "translateY(-2px)";
        e.currentTarget.style.boxShadow =
          "0 8px 24px rgba(31, 35, 29, 0.14), 0 2px 6px rgba(31, 35, 29, 0.1)";
      }}
      onPointerLeave={(e) => {
        if (resizing || isBeingDragged) return;
        e.currentTarget.style.transform = "";
        e.currentTarget.style.boxShadow =
          "0 2px 8px rgba(31, 35, 29, 0.08), 0 1px 2px rgba(31, 35, 29, 0.06)";
      }}
    >
      <div
        className="card-left"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "6px 8px",
          height: "100%",
          overflow: "hidden"
        }}
      >
        <div
          className="card-dot"
          style={{ width: 8, height: 8, borderRadius: "50%", background: categoryColor, flexShrink: 0 }}
        />
        <div className="card-body" style={{ minWidth: 0 }}>
          <div
            className="card-title"
            style={{
              fontSize: 12,
              fontWeight: 700,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              color: "inherit"
            }}
            title={task.title}
          >
            {task.title}
          </div>
          <div
            className="card-time"
            style={{
              fontSize: 9.5,
              color: "inherit",
              marginTop: 2,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis"
            }}
          >
            {start && end ? `${start} - ${end}` : start || "All day"}
            {task.category ? ` · ${task.category}` : ""}
          </div>
        </div>
      </div>

      <div className="card-actions" style={{ padding: "4px 6px", display: "flex", alignItems: "center", gap: 5 }}>
        <button
          type="button"
          data-action
          className="icon-button"
          aria-label="Toggle completion"
          onClick={handleToggle}
          style={{ padding: 4 }}
        >
          {isComplete ? (
            <CheckCircle2 size={13} stroke={isComplete ? categoryColor : "#b7bcb1"} fill={isComplete ? categoryColor : "none"} />
          ) : (
            <CalendarDays size={13} stroke="#b7bcb1" />
          )}
        </button>
        <button
          type="button"
          data-action
          className="icon-button"
          aria-label="Focus"
          title="Focus mode"
          onClick={handleFocus}
          style={{ padding: 4 }}
        >
          <Play size={13} stroke={categoryColor} />
        </button>
        {!isComplete && (
          <>
            <button
              type="button"
              data-action
              className="icon-button"
              aria-label="Edit"
              title="Edit task"
              onClick={handleEditClick}
              style={{ padding: 4 }}
            >
              <Pencil size={13} stroke="#b7bcb1" />
            </button>
            <button
              type="button"
              data-action
              className="icon-button danger"
              aria-label="Delete"
              title="Delete task"
              onClick={handleDelete}
              style={{ padding: 4, color: "#a46052" }}
            >
              <Trash2 size={13} stroke="#a46052" />
            </button>
          </>
        )}
        {selected && (
          <span
            className="card-badge"
            style={{
              fontSize: 8,
              padding: "1px 5px",
              borderRadius: 9,
              background: categoryColor,
              color: "#fff",
              fontWeight: 700,
              marginLeft: 6
            }}
          >
            {duration} min
          </span>
        )}
      </div>

      {!segmentInfo || segmentInfo.isLast ? <div
        className="resize-handle resize-handle-bottom"
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          height: 6,
          cursor: "ns-resize",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: categoryColor,
          zIndex: 2
        }}
        onPointerDown={(e) => startResize(e, "bottom")}
      >
        <span style={{ fontSize: 9, lineHeight: 1, opacity: 0.6 }}>↕</span>
      </div> : null}

      {!segmentInfo || segmentInfo.isFirst ? <div
        className="resize-handle resize-handle-top"
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: 0,
          height: 6,
          cursor: "ns-resize",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: categoryColor,
          zIndex: 2
        }}
        onPointerDown={(e) => startResize(e, "top")}
      >
        <span style={{ fontSize: 9, lineHeight: 1, opacity: 0.6 }}>↕</span>
      </div> : null}
    </div>
  );
}

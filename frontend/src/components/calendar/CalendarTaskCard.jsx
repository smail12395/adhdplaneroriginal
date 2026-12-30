import { useState, useRef, useEffect } from "react";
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
import { resizeSchedule } from "../../lib/calendarResize.js";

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
  const resizeCleanup = useRef(null);
  useEffect(() => () => resizeCleanup.current?.(), []);
  const [resizePreview, setResizePreview] = useState(null);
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
    top: `${resizePreview?.top ?? top}px`,
    height: `${Math.max(resizePreview?.height ?? height, 28)}px`,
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
    if (event.button !== 0) return;
    event.stopPropagation();
    event.preventDefault();
    resizeCleanup.current?.();
    const column = cardRef.current.closest(".day-column");
    if (!column) return;
    const rect = column.getBoundingClientRect();
    const dayMinutes = Number(column.dataset.dayMinutes) || 1440;
    const dayStart = Number(column.dataset.startMs);
    if (!rect.height || !Number.isFinite(dayStart)) return;
    const scale = rect.height / dayMinutes;
    const pointerId = event.pointerId;
    const initialY = event.clientY;
    const previousUserSelect = document.body.style.userSelect;
    const initial = { start: task.scheduledStart, end: task.scheduledEnd, dayStart, dayMinutes, edge };
    function calculate(clientY) {
      const endpoint = new Date(edge === "top" ? initial.start : initial.end).getTime();
      const delta = Math.round((clientY - initialY) / scale / 5) * 5;
      return resizeSchedule({ ...initial, minute: (endpoint - dayStart) / 60000 + delta });
    }
    setResizing(true);
    document.body.style.userSelect = "none";

    const onMove = (ev) => {
      if (ev.pointerId !== pointerId) return;
      if (Math.abs(ev.clientY - initialY) < 3) return;
      const result = calculate(ev.clientY);
      if (result) setResizePreview({ top: result.topMinutes * scale, height: result.heightMinutes * scale });
    };

    const cleanup = (updateState = true) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("blur", onCancel);
      if (updateState === true) {
        setResizing(false);
        setResizePreview(null);
      }
      document.body.style.userSelect = previousUserSelect;
      resizeCleanup.current = null;
    };
    const onCancel = (ev) => {
      if (ev.type === "pointercancel" && ev.pointerId !== pointerId) return;
      cleanup();
    };
    const onUp = (ev) => {
      if (ev.pointerId !== pointerId) return;
      const result = Math.abs(ev.clientY - initialY) >= 3 ? calculate(ev.clientY) : null;
      cleanup();
      if (result?.patch) onResizeEnd(originalId, result.patch);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("blur", onCancel);
    resizeCleanup.current = () => cleanup(false);
  }

  return (
    <div
      ref={cardRef}
      style={cardStyle}
      className={`calendar-task-card task-painted ${isBeingDragged ? "being-dragged" : ""} ${isMultiDay ? "multi-day-segment" : ""}`}
      data-task={originalId}
      onPointerDown={e => dragHandle.onPointerDown(e, task, {
        segmentStart: segmentInfo?.segmentStart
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
          touchAction: "none",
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
          touchAction: "none",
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

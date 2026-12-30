import { useEffect, useRef } from "react";

// Start moving only after a pointer travels beyond the click threshold.
export function useTaskDragHandle(onDragStart) {
  const cleanup = useRef(null);
  const moved = useRef(false);
  useEffect(() => () => cleanup.current?.(), []);

  function onPointerDown(event, task, info = {}) {
    if (event.button !== 0 || event.target.closest("[data-action], .resize-handle")) return;
    cleanup.current?.();
    moved.current = false;
    const x = event.clientX, y = event.clientY;
    const pointerId = event.pointerId;
    event.currentTarget.setPointerCapture?.(pointerId);
    const column = event.currentTarget.closest(".day-column");
    const rect = column?.getBoundingClientRect();
    const segmentStart = info.segmentStart && new Date(info.segmentStart);
    const cardRect = event.currentTarget.getBoundingClientRect();
    const dayMinutes = Number(column?.dataset.dayMinutes) || 1440;
    const grabOffsetMinutes = rect?.height && segmentStart
      ? (segmentStart - new Date(task.scheduledStart)) / 60000 + (y - cardRect.top) / rect.height * dayMinutes
      : 0;
    function move(e) {
      if (e.pointerId !== pointerId || moved.current) return;
      if (Math.hypot(e.clientX - x, e.clientY - y) < 6) return;
      moved.current = true;
      onDragStart(task, "move", { ...info, grabOffsetMinutes, pointerId, point: { x: e.clientX, y: e.clientY } });
    }
    function finish(e) {
      if (e.pointerId === pointerId) remove();
    }
    function remove() {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
      cleanup.current = null;
    }
    cleanup.current = remove;
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
  }
  return { onPointerDown, wasDragged: () => moved.current };
}

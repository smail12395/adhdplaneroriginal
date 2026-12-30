import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { Timeline } from "../src/components/calendar/Timeline.jsx";
import { useCalendar } from "../src/hooks/useCalendar.js";
import { api } from "../src/lib/api.js";
import "../src/styles.css";

// In-memory API for exercising real pointer handlers without changing user data.
const dateKey = "2026-01-15";
const user = { _id: "fixture", timeZone: "America/New_York", timeFormat: "24h" };
let task = {
  _id: "fixture-task", title: "Drag and resize fixture", status: "todo",
  scheduledStart: "2026-01-15T14:00:00.000Z", scheduledEnd: "2026-01-15T15:00:00.000Z"
};
let report = () => {};
api.getTasks = async () => ({ data: [{ ...task }] });
api.getTaskCategories = async () => ({ data: [] });
api.rescheduleTask = async (_id, patch) => {
  task = { ...task, ...patch };
  report({ ...task });
  return { data: { ...task } };
};

function Fixture() {
  const calendar = useCalendar({ user, view: "day", initialDate: dateKey });
  const scroll = useRef(null);
  const [saved, setSaved] = useState(task);
  useEffect(() => {
    report = setSaved;
    if (scroll.current) scroll.current.scrollTop = 350;
    return () => { report = () => {}; };
  }, []);
  return <main style={{ maxWidth: 700, margin: "20px auto" }}>
    <h1>Calendar interaction fixture</h1>
    <output data-testid="saved-schedule">{saved.scheduledStart} – {saved.scheduledEnd}</output>
    {calendar.error && <p role="alert">{calendar.error}</p>}
    <div ref={scroll} style={{ height: 620, overflow: "auto", border: "1px solid #ccc" }}>
      <Timeline dateKeys={[dateKey]} tasks={calendar.tasks} timeZone={user.timeZone}
        timeFormat={user.timeFormat} locale="en-US" showTodayButton={false}
        onSlotClick={() => {}} onDragStart={calendar.onDragStart} onDragMove={calendar.onDragMove}
        dragging={calendar.dragging} dragTarget={calendar.dragTarget} dragPoint={calendar.dragPoint}
        onEdit={() => {}} onToggle={() => {}} onDelete={() => {}} onResizeEnd={calendar.resizeTask} />
    </div>
  </main>;
}

createRoot(document.getElementById("root")).render(<MemoryRouter><Fixture /></MemoryRouter>);

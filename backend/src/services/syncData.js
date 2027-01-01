const TASK_FIELDS = [
  "title",
  "color",
  "description",
  "priority",
  "status",
  "dueDate",
  "estimatedMinutes",
  "actualMinutes",
  "energyRequired",
  "category",
  "projectId",
  "parentTaskId",
  "scheduledStart",
  "scheduledEnd",
  "recurrence",
  "seriesId",
  "occurrenceDate",
  "skippedAt",
  "completedAt"
];

export function buildTaskData(payload, userId, id, existing = false) {
  const data = {};
  for (const field of TASK_FIELDS) {
    if (payload[field] !== undefined) data[field] = payload[field];
  }
  if ((!existing || data.title !== undefined) && (!data.title || typeof data.title !== "string" || !data.title.trim())) {
    const error = new Error("Task title is required");
    error.statusCode = 400;
    throw error;
  }
  if (!existing) {
    data.status ||= "todo";
    data.priority ||= "medium";
    data.energyRequired ||= "medium";
    data.description ||= "";
  }
  if (data.status !== undefined && data.completedAt === undefined) {
    data.completedAt = data.status === "completed" ? new Date() : null;
  }
  data.userId = userId;
  data.clientId = id;
  return data;
}

// Track each stream separately so a full page cannot skip later changes.
export function decodeCursor(raw) {
  if (!raw) return { tasks: { time: new Date(0).toISOString() }, deleted: { time: new Date(0).toISOString() } };
  let positions;
  try {
    if (String(raw).startsWith("v1.")) {
      positions = JSON.parse(Buffer.from(String(raw).slice(3), "base64url").toString("utf8"));
    } else {
      const time = new Date(String(raw)).toISOString();
      positions = { tasks: { time }, deleted: { time } };
    }
    for (const position of [positions.tasks, positions.deleted]) {
      if (!position || Number.isNaN(new Date(position.time).getTime()) ||
          (position.id && !/^[0-9a-fA-F]{24}$/.test(position.id))) throw new Error();
    }
    return positions;
  } catch {
    const error = new Error("Invalid cursor");
    error.statusCode = 400;
    throw error;
  }
}

export function afterPosition(field, position) {
  const time = new Date(position.time);
  return position.id
    ? { $or: [{ [field]: { $gt: time } }, { [field]: time, _id: { $gt: position.id } }] }
    : { [field]: { $gt: time } };
}

export function advancePosition(rows, field, previous) {
  const last = rows.at(-1);
  return last ? { time: new Date(last[field]).toISOString(), id: String(last._id) } : previous;
}


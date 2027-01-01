const PRIORITY_SCORE = { high: 30, medium: 15, low: 5 };

const ENERGY_WEIGHTS = {
  low: { low: 100, medium: 60, high: 10 },
  medium: { low: 60, medium: 100, high: 40 },
  high: { low: 30, medium: 70, high: 100 }
};

const ENERGY_LEVELS = ["low", "medium", "high"];
const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

function toFiniteNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function isOpenTask(task) {
  if (!task || task.deletedAt) return false;
  return task.status !== "completed" && task.status !== "archived";
}

export function getTaskDurationMinutes(task) {
  const minutes = toFiniteNumber(task?.estimatedMinutes);
  return minutes !== null && minutes > 0 ? minutes : null;
}

export function fitsAvailableTime(task, availableMinutes) {
  const duration = getTaskDurationMinutes(task);
  if (duration === null) return true;
  if (availableMinutes === null || availableMinutes <= 0) return true;
  return duration <= availableMinutes;
}

function dueTimestamp(task) {
  if (!task?.dueDate) return Infinity;
  const time = new Date(task.dueDate).getTime();
  return Number.isFinite(time) ? time : Infinity;
}

function priorityRank(task) {
  return task.priority === "high" ? 2 : task.priority === "medium" ? 1 : 0;
}

function compareTasks(a, b) {
  if (b.score !== a.score) return b.score - a.score;
  const aDue = dueTimestamp(a);
  const bDue = dueTimestamp(b);
  if (aDue !== bDue) return aDue - bDue;
  const aPriority = priorityRank(a);
  const bPriority = priorityRank(b);
  if (aPriority !== bPriority) return bPriority - aPriority;
  return String(a.title || "").localeCompare(String(b.title || ""));
}

export function calculateTaskScore(task, context = {}) {
  if (!task) return 0;
  const energyLevel = ENERGY_LEVELS.includes(context.energyLevel) ? context.energyLevel : null;
  const availableMinutes = toFiniteNumber(context.availableMinutes);
  const now = toFiniteNumber(context.now) ?? Date.now();
  let score = PRIORITY_SCORE[task.priority] ?? 0;

  if (energyLevel) {
    score += ENERGY_WEIGHTS[energyLevel][task.energyRequired] ?? ENERGY_WEIGHTS[energyLevel].medium;
  }

  const duration = getTaskDurationMinutes(task);
  if (duration !== null) {
    if (availableMinutes !== null && availableMinutes > 0) {
      score += duration <= availableMinutes ? 20 : -100;
    } else {
      score += 20;
    }
  } else {
    score += 8;
  }

  if (task.status === "in-progress") score += 15;

  if (task.dueDate) {
    const due = new Date(task.dueDate).getTime();
    if (Number.isFinite(due)) {
      if (due < now) score += 25;
      else {
        const days = (due - now) / DAY_MS;
        if (days <= 1) score += 18;
        else if (days <= 2) score += 12;
        else if (days <= 7) score += 6;
        else if (days <= 30) score += 2;
      }
    }
  }

  if (task.scheduledStart) {
    const start = new Date(task.scheduledStart).getTime();
    const end = task.scheduledEnd ? new Date(task.scheduledEnd).getTime() : null;
    if (Number.isFinite(start)) {
      if (start <= now && (end === null || !Number.isFinite(end) || end > now)) score += 12;
      else if (start > now && start - now <= HOUR_MS) score += 6;
    }
  }

  return score;
}

export function rankTasks(tasks, context = {}, limit = 3) {
  const availableMinutes = toFiniteNumber(context.availableMinutes);
  const energyLevel = ENERGY_LEVELS.includes(context.energyLevel) ? context.energyLevel : null;
  const now = toFiniteNumber(context.now) ?? Date.now();
  const maxResults = Math.max(0, Math.floor(Number(limit)) || 0);
  const source = Array.isArray(tasks) ? tasks : [];

  return source
    .filter(isOpenTask)
    .filter((task) => fitsAvailableTime(task, availableMinutes))
    .map((task) => ({
      ...task,
      score: calculateTaskScore(task, { ...context, energyLevel, availableMinutes, now })
    }))
    .sort(compareTasks)
    .slice(0, maxResults);
}
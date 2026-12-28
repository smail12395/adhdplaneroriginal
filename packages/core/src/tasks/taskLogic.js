const PRIORITY_SCORE = { high: 30, medium: 15, low: 5 };

/**
 * Pure function: no HTTP, database, browser, or Node-specific dependencies.
 * Shared by web, desktop, mobile, and backend.
 */
export function calculateTaskScore(task, context = {}) {
  let score = PRIORITY_SCORE[task.priority] ?? 0;

  if (context.energyLevel && task.energyRequired === context.energyLevel) {
    score += 25;
  }

  if (
    Number.isFinite(context.availableMinutes) &&
    Number.isFinite(task.estimatedMinutes) &&
    task.estimatedMinutes <= context.availableMinutes
  ) {
    score += 20;
  }

  if (task.status === "in-progress") score += 15;

  if (task.dueDate) {
    const due = new Date(task.dueDate).getTime();
    if (Number.isFinite(due) && due < Date.now()) score += 10;
  }

  return score;
}

export function rankTasks(tasks, context = {}, limit = 3) {
  return tasks
    .filter((task) => !["completed", "archived"].includes(task.status))
    .map((task) => ({ ...task, score: calculateTaskScore(task, context) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(0, limit));
}

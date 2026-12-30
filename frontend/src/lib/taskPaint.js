import { taskPaint } from "@adhd-planner/core";

export function taskPaintStyle(task) {
  const light = taskPaint(task), dark = taskPaint(task, true);
  return {
    "--task-bg": light.background, "--task-edge": light.edge, "--task-ink": light.text,
    "--task-dark-bg": dark.background, "--task-dark-edge": dark.edge, "--task-dark-ink": dark.text
  };
}

import { z } from "zod";
import { recurrenceSchema } from "./planningSchema.js";
import { TASK_COLOR_PATTERN } from "../tasks/taskColor.js";

export const taskPrioritySchema = z.enum(["low", "medium", "high"]);
export const taskStatusSchema = z.enum([
  "inbox",
  "todo",
  "in-progress",
  "completed",
  "archived"
]);

const taskFields = z.object({
  title: z.string().trim().min(1).max(160),
  color: z.string().regex(TASK_COLOR_PATTERN, "Use a six-digit hex color").transform(v => v.toLowerCase()).optional(),
  description: z.string().trim().max(2000).default(""),
  priority: taskPrioritySchema.default("medium"),
  status: taskStatusSchema.default("todo"),
  dueDate: z.string().datetime().nullable().optional(),
  estimatedMinutes: z.number().int().min(1).max(1440).nullable().optional(),
  actualMinutes: z.number().int().min(1).max(1440).nullable().optional(),
  energyRequired: z.enum(["low", "medium", "high"]).default("medium"),
  category: z.string().trim().max(80).optional(),
  projectId: z.string().min(1).nullable().optional(),
  parentTaskId: z.string().min(1).nullable().optional(),
  scheduledStart: z.string().datetime().nullable().optional(),
  scheduledEnd: z.string().datetime().nullable().optional(),
  recurrence: recurrenceSchema.nullable().optional()
});

function validateSchedule(value, ctx) {
  if (
    value.scheduledStart &&
    value.scheduledEnd &&
    new Date(value.scheduledEnd) <= new Date(value.scheduledStart)
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "scheduledEnd must be after scheduledStart"
    });
  }
}

export const createTaskSchema = taskFields.superRefine(validateSchedule);
export const updateTaskSchema = taskFields.partial().superRefine(validateSchedule);

const dateQuerySchema = z
  .string()
  .refine((value) => Number.isFinite(new Date(value).getTime()), "Invalid date");

export const taskListQuerySchema = z.object({
  search: z.string().trim().max(160).optional(),
  status: taskStatusSchema.optional(),
  priority: taskPrioritySchema.optional(),
  category: z.string().trim().max(80).optional(),
  dueFrom: dateQuerySchema.optional(),
  dueTo: dateQuerySchema.optional(),
  scheduledFrom: dateQuerySchema.optional(),
  scheduledTo: dateQuerySchema.optional(),
  parentTaskId: z.string().min(1).optional(),
  sort: z.enum(["updatedAt", "dueDate", "priority"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(500).default(50),
  includeMeta: z.enum(["true", "false"]).optional()
});

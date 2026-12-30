import { z } from "zod";
import { isValidTimeZone } from "../timezones/timeZone.js";

export const recurrenceSchema = z.object({
  frequency: z.enum(["daily", "weekdays", "weekly", "selected-weekdays", "monthly", "custom"]),
  interval: z.number().int().min(1).max(365).default(1),
  weekdays: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  startDate: z.string().datetime(),
  timeZone: z.string().refine(isValidTimeZone, "Invalid IANA timezone").optional(),
  localTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
  endDate: z.string().datetime().nullable().optional()
}).superRefine((value, ctx) => {
  if (
    ["weekly", "selected-weekdays"].includes(value.frequency) &&
    (!value.weekdays || value.weekdays.length === 0)
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "weekdays is required for weekly recurrence"
    });
  }
});

export const inboxCreateSchema = z.object({
  title: z.string().trim().min(1).max(160),
  notes: z.string().trim().max(2000).default(""),
  priority: z.enum(["low", "medium", "high"]).default("medium"),
  category: z.string().trim().max(80).optional(),
  estimatedMinutes: z.number().int().min(1).max(1440).nullable().optional(),
  dueDate: z.string().datetime().nullable().optional()
});

export const inboxUpdateSchema = inboxCreateSchema.partial();

export const inboxConvertSchema = z.object({
  energyRequired: z.enum(["low", "medium", "high"]).optional(),
  title: z.string().trim().min(1).max(160).optional(),
  description: z.string().trim().max(2000).optional(),
  priority: z.enum(["low", "medium", "high"]).optional(),
  category: z.string().trim().max(80).optional(),
  estimatedMinutes: z.number().int().min(1).max(1440).nullable().optional(),
  dueDate: z.string().datetime().nullable().optional()
});

const timeBlockFields = z.object({
  taskId: z.string().min(1).nullable().optional(),
  title: z.string().trim().min(1).max(160).optional(),
  startAt: z.string().datetime(),
  endAt: z.string().datetime(),
  flexible: z.boolean().default(false)
});

function validateTimeBlock(value, ctx) {
  if (new Date(value.endAt) <= new Date(value.startAt)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "endAt must be after startAt"
    });
  }
}

export const timeBlockCreateSchema =
  timeBlockFields.superRefine(validateTimeBlock);
export const timeBlockUpdateSchema =
  timeBlockFields.partial().superRefine(validateTimeBlock);

export const rescheduleSchema = z.object({
  dueDate: z.string().datetime().nullable(),
  scheduledStart: z.string().datetime().nullable().optional(),
  scheduledEnd: z.string().datetime().nullable().optional()
}).superRefine((value, ctx) => {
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
});

export const recurringGenerateSchema = z.object({
  from: z.string().datetime(),
  to: z.string().datetime()
}).superRefine((value, ctx) => {
  if (new Date(value.to) <= new Date(value.from)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "to must be after from"
    });
  }
});

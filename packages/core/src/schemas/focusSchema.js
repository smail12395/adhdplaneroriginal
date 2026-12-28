import { z } from "zod";

export const focusSessionSchema = z.object({
  taskId: z.string().regex(/^[a-f\d]{24}$/i).nullable().optional(),
  startedAt: z.string().datetime(),
  endedAt: z.string().datetime(),
  durationSeconds: z.number().int().min(1).max(86400),
  outcome: z.enum(["completed", "stopped"])
}).superRefine((value, ctx) => {
  if (new Date(value.endedAt) < new Date(value.startedAt)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["endedAt"], message: "End must follow start" });
  }
});

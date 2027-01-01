import { z } from "zod";
import { isValidTimeZone } from "../timezones/timeZone.js";

export const timeZoneSchema = z
  .string()
  .trim()
  .min(1)
  .refine(isValidTimeZone, "Invalid IANA timezone");

export const preferencesSchema = z.object({
  theme: z.enum(["light", "dark", "system"]).optional(),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  calmMode: z.boolean().optional(),
  notifications: z.boolean().optional(),
  energyPreferences: z.record(z.any()).optional(),
  preferredEnergy: z.enum(["low", "medium", "high"]).optional(),
  firstDayOfWeek: z.number().int().min(0).max(6).optional(),
  defaultPlanningPreferences: z.record(z.any()).optional(),
  suggestionPreferences: z.object({
    energyLevel: z.enum(["low", "medium", "high"]).optional(),
    availableTime: z.number().int().min(5).max(1440).optional()
  }).optional()
});

export const profileUpdateSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  avatar: z.string().url().max(2048).nullable().optional(),
  timeZone: timeZoneSchema.optional(),
  timeZoneMode: z.enum(["automatic", "manual"]).optional(),
  locale: z.string().trim().min(2).max(35).optional(),
  timeFormat: z.enum(["12h", "24h"]).optional(),
  preferences: preferencesSchema.optional()
});

export const preferencesUpdateSchema = z.object({
  timeZone: timeZoneSchema.optional(),
  timeZoneMode: z.enum(["automatic", "manual"]).optional(),
  detectedTimeZone: timeZoneSchema.optional(),
  locale: z.string().trim().min(2).max(35).optional(),
  timeFormat: z.enum(["12h", "24h"]).optional(),
  preferences: preferencesSchema.optional()
});

export const passwordUpdateSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(6).max(128)
});

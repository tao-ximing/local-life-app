import { z } from "zod";

import { diffInCalendarDays, isValidDateKey, todayKey } from "@/lib/date";

export const MAX_PERIOD_DAYS = 15;

const dateKey = z.string().refine(isValidDateKey, "Invalid date.");

/** Shared by period-log create and edit. */
export const periodRangeSchema = z
  .object({
    startDate: dateKey,
    endDate: dateKey,
  })
  .refine((value) => value.startDate <= value.endDate, {
    message: "End date must be on or after start date.",
    path: ["endDate"],
  })
  .refine((value) => diffInCalendarDays(value.endDate, value.startDate) < MAX_PERIOD_DAYS, {
    message: `Period range must be between 1 and ${MAX_PERIOD_DAYS} days.`,
    path: ["endDate"],
  });

// Shared with the cycle settings form (steppers and inline checks).
export const CYCLE_LENGTH_RANGE = { min: 10, max: 90 } as const;
export const PERIOD_LENGTH_RANGE = { min: 1, max: 14 } as const;

export const cycleSettingsSchema = z
  .object({
    cycleLength: z.number().int().min(CYCLE_LENGTH_RANGE.min).max(CYCLE_LENGTH_RANGE.max),
    periodLength: z.number().int().min(PERIOD_LENGTH_RANGE.min).max(PERIOD_LENGTH_RANGE.max),
    lastPeriodStart: dateKey,
  })
  .refine((value) => value.periodLength < value.cycleLength, {
    message: "Period length must be shorter than the cycle length.",
    path: ["periodLength"],
  });

export const NICKNAME_MAX = 40;

// Must match db/schema.sql: profiles.height_cm INTEGER, profiles.weight_kg NUMERIC(5,1).
export const HEIGHT_RANGE = { min: 50, max: 250 } as const;
export const WEIGHT_RANGE = { min: 20, max: 300 } as const;

export const profileSchema = z.object({
  nickname: z.string().trim().min(1).max(NICKNAME_MAX),
  birthday: dateKey.refine((value) => value <= todayKey(), "Birthday cannot be in the future.").nullable(),
  heightCm: z.number().int().min(HEIGHT_RANGE.min).max(HEIGHT_RANGE.max).nullable(),
  weightKg: z
    .number()
    .min(WEIGHT_RANGE.min)
    .max(WEIGHT_RANGE.max)
    .refine((value) => Math.round(value * 10) === value * 10, "Use at most one decimal place.")
    .nullable(),
});

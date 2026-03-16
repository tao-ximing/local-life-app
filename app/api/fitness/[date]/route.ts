import { NextResponse } from "next/server";
import { z } from "zod";

import { isValidDateKey } from "@/lib/date";
import { sanitizeFitnessExercise } from "@/lib/server/fitness";
import { getFitness, saveFitness } from "@/lib/server/queries";

const exerciseSchema = z.object({
  id: z.string().min(1),
  name: z.string().default(""),
  exerciseType: z.enum(["cardio", "strength"]).default("strength"),
  repetitions: z.number().int().nullable(),
  sets: z.number().int().nullable(),
  durationMinutes: z.number().int().nullable(),
  weightKg: z.string().nullable().default(null),
  durationSeconds: z.number().int().nullable().default(null),
  caloriesLow: z.number().int().nullable(),
  caloriesHigh: z.number().int().nullable(),
});

const fitnessSchema = z.object({
  summary: z.string().default(""),
  notes: z.string().default(""),
  exercises: z.array(exerciseSchema).default([]),
  calorieEstimate: z
    .object({
      low: z.number().int().nullable(),
      high: z.number().int().nullable(),
      summary: z.string().default(""),
      method: z.enum(["ai", "formula", "heuristic"]).nullable(),
    })
    .nullable()
    .optional(),
});

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ date: string }> },
) {
  const { date } = await params;

  if (!isValidDateKey(date)) {
    return NextResponse.json({ message: "Invalid date." }, { status: 400 });
  }

  return NextResponse.json({ fitness: await getFitness(date) });
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ date: string }> },
) {
  const { date } = await params;

  if (!isValidDateKey(date)) {
    return NextResponse.json({ message: "Invalid date." }, { status: 400 });
  }

  const body = await request.json().catch(() => null);
  const parsed = fitnessSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json({ message: "Please submit a valid fitness record." }, { status: 400 });
  }

  await saveFitness(date, {
    summary: parsed.data.summary.trim(),
    notes: parsed.data.notes.trim(),
    exercises: parsed.data.exercises.map((item) => sanitizeFitnessExercise(item)),
    calorieEstimate: parsed.data.calorieEstimate ?? null,
  });

  return NextResponse.json({ success: true });
}

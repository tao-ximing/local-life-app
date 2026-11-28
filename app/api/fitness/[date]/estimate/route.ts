import { NextResponse } from "next/server";
import { z } from "zod";

import { isValidDateKey } from "@/lib/date";
import { getMessages, type Messages } from "@/lib/i18n";
import { runGeminiJson } from "@/lib/server/ai";
import { getLanguage } from "@/lib/server/i18n";
import {
  applyFitnessFormula,
  buildFitnessFormulaKey,
  combineFitnessEstimate,
  findPresetFitnessFormula,
  getGenericFallbackFormula,
  normalizeExerciseName,
  sanitizeFitnessExercise,
} from "@/lib/server/fitness";
import {
  getFitnessCalorieFormulas,
  getProfile,
  saveFitnessCalorieFormulas,
} from "@/lib/server/queries";
import type { FitnessCalorieFormulaInput, FitnessExercise } from "@/lib/types";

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

const aiFormulaSchema = z.object({
  formulas: z
    .array(
      z.object({
        id: z.string(),
        // Bounds keep values plausible and inside the NUMERIC precision of
        // fitness_calorie_formulas (db/schema.sql).
        met: z.number().positive().max(25),
        secondsPerRep: z.number().min(0).max(600).nullable().optional().default(null),
        restSecondsPerSet: z.number().min(0).max(3600).nullable().optional().default(null),
        baseMinutes: z.number().min(0).max(240).nullable().optional().default(null),
        notes: z.string().max(2000).optional().default(""),
      }),
    )
    // An empty list is treated as a failed model so the next one is tried.
    .min(1),
  summary: z.string().optional().default(""),
});

const requestSchema = z.object({
  summary: z.string().default(""),
  notes: z.string().default(""),
  exercises: z.array(exerciseSchema).default([]),
});

function buildEstimateSummary({
  currentAiUsed,
  cacheUsed,
  presetUsed,
  aiSummary,
  text,
}: {
  currentAiUsed: boolean;
  cacheUsed: boolean;
  presetUsed: boolean;
  aiSummary: string | null | undefined;
  text: Messages["fitness"]["estimateSummaries"];
}) {
  if (currentAiUsed && aiSummary?.trim()) {
    return aiSummary.trim();
  }

  if (currentAiUsed) {
    return text.newFormulas;
  }

  if (cacheUsed && presetUsed) {
    return text.cachedPlusPreset;
  }

  if (cacheUsed) {
    return text.cached;
  }

  return text.preset;
}

function buildMethod({
  currentAiUsed,
  cacheUsed,
}: {
  currentAiUsed: boolean;
  cacheUsed: boolean;
}) {
  if (currentAiUsed) {
    return "ai" as const;
  }

  if (cacheUsed) {
    return "formula" as const;
  }

  return "heuristic" as const;
}

function toFormulaInput(
  exercise: FitnessExercise,
  response: {
    met: number;
    secondsPerRep: number | null;
    restSecondsPerSet: number | null;
    baseMinutes: number | null;
    notes: string;
  },
): FitnessCalorieFormulaInput | null {
  const normalizedName = normalizeExerciseName(exercise.name);

  if (!normalizedName || !Number.isFinite(response.met) || response.met <= 0) {
    return null;
  }

  return {
    normalizedName,
    displayName: exercise.name,
    exerciseType: exercise.exerciseType,
    metValue: response.met,
    secondsPerRep:
      typeof response.secondsPerRep === "number" && response.secondsPerRep > 0
        ? response.secondsPerRep
        : null,
    restSecondsPerSet:
      typeof response.restSecondsPerSet === "number" && response.restSecondsPerSet >= 0
        ? response.restSecondsPerSet
        : null,
    baseMinutes:
      typeof response.baseMinutes === "number" && response.baseMinutes >= 0 ? response.baseMinutes : null,
    notes: response.notes.trim(),
    source: "ai",
  };
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ date: string }> },
) {
  const { date } = await params;

  if (!isValidDateKey(date)) {
    return NextResponse.json({ message: "Invalid date." }, { status: 400 });
  }

  const body = await request.json().catch(() => null);
  const parsed = requestSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json({ message: "Invalid fitness payload." }, { status: 400 });
  }

  const exercises = parsed.data.exercises.map((exercise) => sanitizeFitnessExercise(exercise));
  const namedExercises = exercises.filter((exercise) => exercise.name);

  const [profile, cachedFormulas] = await Promise.all([
    getProfile(),
    getFitnessCalorieFormulas(
      namedExercises.map((exercise) => ({
        normalizedName: normalizeExerciseName(exercise.name),
        exerciseType: exercise.exerciseType,
      })),
    ),
  ]);

  const formulaMap = new Map(
    cachedFormulas.map((formula) => [buildFitnessFormulaKey(formula.normalizedName, formula.exerciseType), formula]),
  );
  let cacheUsed = false;
  let presetUsed = false;
  let currentAiUsed = false;

  let resolved = exercises.map((exercise) => {
    if (!exercise.name) {
      return exercise;
    }

    const cacheKey = buildFitnessFormulaKey(normalizeExerciseName(exercise.name), exercise.exerciseType);
    const cachedFormula = formulaMap.get(cacheKey);

    if (cachedFormula) {
      const estimated = applyFitnessFormula(exercise, profile, cachedFormula);

      if (estimated) {
        cacheUsed = true;
        return estimated;
      }
    }

    const presetFormula = findPresetFitnessFormula(exercise);

    if (!presetFormula) {
      return exercise;
    }

    const estimated = applyFitnessFormula(exercise, profile, presetFormula);

    if (estimated) {
      presetUsed = true;
      return estimated;
    }

    return exercise;
  });

  const unresolved = resolved.filter(
    (exercise) =>
      exercise.name &&
      (exercise.caloriesLow === null || exercise.caloriesHigh === null),
  );

  let aiSummary = "";

  if (unresolved.length > 0) {
    try {
      // Privacy: only exercise names, types and numeric parameters are sent.
      // No birthday, body data, workout notes or photo references leave the server.
      const aiResponse = await runGeminiJson(
        `
Reply with a filled JSON object only. No markdown. No extra text.
Schema:
{"formulas":[{"id":"string","met":number,"secondsPerRep":number|null,"restSecondsPerSet":number|null,"baseMinutes":number|null,"notes":"string"}],"summary":"string"}
Task: return reusable MET-based formulas for the listed exercises for an adult woman. The backend will compute actual calories — you only provide the formula parameters.
Rules:
- Respect each exercise's provided exerciseType.
- Cardio exercises: only return met. Set secondsPerRep, restSecondsPerSet, and baseMinutes to null.
- Strength exercises with reps: return met, secondsPerRep (active seconds per rep), restSecondsPerSet, baseMinutes (setup time).
- Strength exercises with durationSeconds (isometric, e.g. plank): return met. Set secondsPerRep to null (backend uses durationSeconds directly). Still provide restSecondsPerSet and baseMinutes if relevant.
- Prefer conservative, reusable assumptions over one-off guesses.
Exercises needing formulas: ${JSON.stringify(
          unresolved.map((exercise) => ({
            id: exercise.id,
            name: exercise.name,
            exerciseType: exercise.exerciseType,
            durationMinutes: exercise.durationMinutes,
            sets: exercise.sets,
            repetitions: exercise.repetitions,
            weightKg: exercise.weightKg,
            durationSeconds: exercise.durationSeconds,
          })),
        )}
Output the JSON now.
        `.trim(),
        aiFormulaSchema,
      );

      aiSummary = aiResponse.summary;

      const formulaInputs = unresolved
        .map((exercise) => {
          const match = aiResponse.formulas.find((item) => item.id === exercise.id);
          return match ? toFormulaInput(exercise, match) : null;
        })
        .filter((item): item is FitnessCalorieFormulaInput => item !== null);

      if (formulaInputs.length > 0) {
        await saveFitnessCalorieFormulas(formulaInputs);

        for (const formula of formulaInputs) {
          formulaMap.set(buildFitnessFormulaKey(formula.normalizedName, formula.exerciseType), {
            ...formula,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          });
        }

        resolved = resolved.map((exercise) => {
          if (!exercise.name) {
            return exercise;
          }

          const formula = formulaMap.get(
            buildFitnessFormulaKey(normalizeExerciseName(exercise.name), exercise.exerciseType),
          );

          if (!formula) {
            return exercise;
          }

          const estimated = applyFitnessFormula(exercise, profile, formula);

          if (estimated) {
            currentAiUsed = true;
            return estimated;
          }

          return exercise;
        });
      }
    } catch (error) {
      console.error("Fitness formula lookup failed:", error);
    }
  }

  resolved = resolved.map((exercise) => {
    if (!exercise.name || (exercise.caloriesLow !== null && exercise.caloriesHigh !== null)) {
      return exercise;
    }

    return applyFitnessFormula(exercise, profile, getGenericFallbackFormula(exercise.exerciseType)) ?? exercise;
  });

  const total = combineFitnessEstimate(resolved);

  if (!total) {
    return NextResponse.json({ message: "Unable to estimate fitness calories." }, { status: 400 });
  }

  return NextResponse.json({
    exercises: resolved,
    estimate: {
      low: total.low,
      high: total.high,
      summary: buildEstimateSummary({
        currentAiUsed,
        cacheUsed,
        presetUsed,
        aiSummary,
        text: getMessages(await getLanguage()).fitness.estimateSummaries,
      }),
      method: buildMethod({ currentAiUsed, cacheUsed }),
    },
  });
}

import type {
  EstimateMethod,
  FitnessCalorieFormula,
  FitnessCalorieFormulaInput,
  FitnessExercise,
  FitnessExerciseType,
  Profile,
} from "@/lib/types";

const PRESET_FORMULAS: Array<
  FitnessCalorieFormulaInput & {
    keywords: string[];
  }
> = [
  {
    keywords: ["walk", "walking", "brisk walk", "\u5feb\u8d70", "\u6b65\u884c", "\u6563\u6b65"],
    normalizedName: "preset-walk",
    displayName: "Walking",
    exerciseType: "cardio",
    metValue: 4.3,
    secondsPerRep: null,
    restSecondsPerSet: null,
    baseMinutes: null,
    notes: "Preset walking MET estimate.",
    source: "preset",
  },
  {
    keywords: ["run", "running", "jog", "\u8dd1\u6b65", "\u6162\u8dd1"],
    normalizedName: "preset-run",
    displayName: "Running",
    exerciseType: "cardio",
    metValue: 8.5,
    secondsPerRep: null,
    restSecondsPerSet: null,
    baseMinutes: null,
    notes: "Preset running MET estimate.",
    source: "preset",
  },
  {
    keywords: ["cycle", "cycling", "bike", "\u9a91\u8f66", "\u9a91\u884c", "\u5355\u8f66"],
    normalizedName: "preset-cycle",
    displayName: "Cycling",
    exerciseType: "cardio",
    metValue: 6.8,
    secondsPerRep: null,
    restSecondsPerSet: null,
    baseMinutes: null,
    notes: "Preset cycling MET estimate.",
    source: "preset",
  },
  {
    keywords: ["swim", "swimming", "\u6e38\u6cf3"],
    normalizedName: "preset-swim",
    displayName: "Swimming",
    exerciseType: "cardio",
    metValue: 6.0,
    secondsPerRep: null,
    restSecondsPerSet: null,
    baseMinutes: null,
    notes: "Preset swimming MET estimate.",
    source: "preset",
  },
  {
    keywords: ["yoga", "\u745c\u4f3d"],
    normalizedName: "preset-yoga",
    displayName: "Yoga",
    exerciseType: "cardio",
    metValue: 3.0,
    secondsPerRep: null,
    restSecondsPerSet: null,
    baseMinutes: null,
    notes: "Preset yoga MET estimate.",
    source: "preset",
  },
  {
    keywords: ["pilates", "\u666e\u62c9\u63d0"],
    normalizedName: "preset-pilates",
    displayName: "Pilates",
    exerciseType: "cardio",
    metValue: 3.3,
    secondsPerRep: null,
    restSecondsPerSet: null,
    baseMinutes: null,
    notes: "Preset Pilates MET estimate.",
    source: "preset",
  },
  {
    keywords: ["dance", "\u8df3\u821e"],
    normalizedName: "preset-dance",
    displayName: "Dance",
    exerciseType: "cardio",
    metValue: 5.0,
    secondsPerRep: null,
    restSecondsPerSet: null,
    baseMinutes: null,
    notes: "Preset dance MET estimate.",
    source: "preset",
  },
  {
    keywords: ["jump rope", "rope", "\u8df3\u7ef3"],
    normalizedName: "preset-jump-rope",
    displayName: "Jump Rope",
    exerciseType: "cardio",
    metValue: 10.0,
    secondsPerRep: null,
    restSecondsPerSet: null,
    baseMinutes: null,
    notes: "Preset jump-rope MET estimate.",
    source: "preset",
  },
  {
    keywords: ["strength", "weights", "weight training", "\u529b\u91cf\u8bad\u7ec3", "\u5668\u68b0"],
    normalizedName: "preset-strength",
    displayName: "Strength Training",
    exerciseType: "strength",
    metValue: 5.0,
    secondsPerRep: 4.5,
    restSecondsPerSet: 75,
    baseMinutes: 4,
    notes: "Preset strength-training timing estimate.",
    source: "preset",
  },
  {
    keywords: ["squat", "squats", "\u6df1\u8e72"],
    normalizedName: "preset-squat",
    displayName: "Squat",
    exerciseType: "strength",
    metValue: 5.0,
    secondsPerRep: 4,
    restSecondsPerSet: 90,
    baseMinutes: 4,
    notes: "Preset squat timing estimate.",
    source: "preset",
  },
  {
    keywords: ["push-up", "push up", "\u4fef\u5367\u6491"],
    normalizedName: "preset-push-up",
    displayName: "Push-up",
    exerciseType: "strength",
    metValue: 4.8,
    secondsPerRep: 3,
    restSecondsPerSet: 60,
    baseMinutes: 3,
    notes: "Preset push-up timing estimate.",
    source: "preset",
  },
  {
    keywords: ["sit-up", "sit up", "\u5377\u8179", "\u4ef0\u5367\u8d77\u5750"],
    normalizedName: "preset-sit-up",
    displayName: "Sit-up",
    exerciseType: "strength",
    metValue: 4.5,
    secondsPerRep: 2.5,
    restSecondsPerSet: 45,
    baseMinutes: 3,
    notes: "Preset sit-up timing estimate.",
    source: "preset",
  },
  {
    keywords: ["plank", "\u5e73\u677f\u652f\u6491"],
    normalizedName: "preset-plank",
    displayName: "Plank",
    exerciseType: "strength",
    metValue: 3.8,
    secondsPerRep: 30,
    restSecondsPerSet: 45,
    baseMinutes: 2,
    notes: "Preset plank timing estimate.",
    source: "preset",
  },
];

const GENERIC_FALLBACK_FORMULAS: Record<FitnessExerciseType, FitnessCalorieFormula> = {
  cardio: {
    normalizedName: "generic-cardio",
    displayName: "Generic Cardio",
    exerciseType: "cardio",
    metValue: 5.5,
    secondsPerRep: null,
    restSecondsPerSet: null,
    baseMinutes: null,
    notes: "Fallback cardio estimate when no cached or preset formula is available.",
    source: "preset",
    createdAt: new Date(0).toISOString(),
    updatedAt: new Date(0).toISOString(),
  },
  strength: {
    normalizedName: "generic-strength",
    displayName: "Generic Strength",
    exerciseType: "strength",
    metValue: 5.0,
    secondsPerRep: 4,
    restSecondsPerSet: 60,
    baseMinutes: 3,
    notes: "Fallback strength estimate when no cached or preset formula is available.",
    source: "preset",
    createdAt: new Date(0).toISOString(),
    updatedAt: new Date(0).toISOString(),
  },
};

function asPositiveInt(value: number | null | undefined) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return null;
  }

  const rounded = Math.round(value);
  return rounded > 0 ? rounded : null;
}

function asPositiveNumber(value: number | null | undefined) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return null;
  }

  return value > 0 ? value : null;
}

export function parseWeightKgValues(raw: string | null | undefined): number[] {
  if (!raw) return [];
  const parts = raw.replace(/\uff0c/g, ",").split(",");
  return parts
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n) && n > 0);
}

export function averageWeightKg(raw: string | null | undefined): number | null {
  const values = parseWeightKgValues(raw);
  if (values.length === 0) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

export function normalizeExerciseName(name: string) {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

export function buildFitnessFormulaKey(normalizedName: string, exerciseType: FitnessExerciseType) {
  return `${exerciseType}:${normalizedName}`;
}

export function sanitizeFitnessExercise(exercise: FitnessExercise): FitnessExercise {
  const exerciseType = exercise.exerciseType === "cardio" ? "cardio" : "strength";
  const repetitions = asPositiveInt(exercise.repetitions);
  const sets = asPositiveInt(exercise.sets);
  const durationMinutes = asPositiveInt(exercise.durationMinutes);
  const durationSeconds = asPositiveInt(exercise.durationSeconds);
  const weightKg = exercise.weightKg?.trim() || null;

  return {
    ...exercise,
    name: exercise.name.trim(),
    exerciseType,
    repetitions: exerciseType === "cardio" ? null : repetitions,
    sets: exerciseType === "cardio" ? null : sets,
    durationMinutes,
    weightKg: exerciseType === "cardio" ? null : weightKg,
    durationSeconds: exerciseType === "cardio" ? null : durationSeconds,
    caloriesLow: asPositiveInt(exercise.caloriesLow),
    caloriesHigh: asPositiveInt(exercise.caloriesHigh),
  };
}

function estimateStrengthDurationMinutes(exercise: FitnessExercise, formula: FitnessCalorieFormula) {
  const sets = asPositiveInt(exercise.sets) ?? 1;
  const restSecondsPerSet = asPositiveNumber(formula.restSecondsPerSet);
  const baseMinutes = asPositiveNumber(formula.baseMinutes) ?? 0;
  const durationSeconds = asPositiveInt(exercise.durationSeconds);
  const reps = asPositiveInt(exercise.repetitions);
  const secondsPerRep = asPositiveNumber(formula.secondsPerRep);

  let activeSeconds: number | null = null;

  if (durationSeconds) {
    activeSeconds = durationSeconds * sets;
  } else if (reps && secondsPerRep) {
    activeSeconds = reps * sets * secondsPerRep;
  }

  if (!activeSeconds) {
    return null;
  }

  const activeMinutes = activeSeconds / 60;
  const restMinutes = ((sets - 1) * (restSecondsPerSet ?? 0)) / 60;
  return Math.max(1, Math.round(baseMinutes + activeMinutes + restMinutes));
}

export function applyFitnessFormula(
  exercise: FitnessExercise,
  profile: Profile,
  formula: FitnessCalorieFormula,
) {
  if (exercise.exerciseType !== formula.exerciseType) {
    return null;
  }

  const weightKg = profile.weightKg ?? 55;
  const durationMinutes =
    exercise.exerciseType === "cardio"
      ? asPositiveInt(exercise.durationMinutes)
      : estimateStrengthDurationMinutes(exercise, formula);

  if (!durationMinutes) {
    return null;
  }

  const calories = formula.metValue * weightKg * (durationMinutes / 60);
  const low = Math.max(1, Math.round(calories * 0.88));
  const high = Math.max(low, Math.round(calories * 1.12));

  return {
    ...exercise,
    durationMinutes,
    caloriesLow: low,
    caloriesHigh: high,
  };
}

export function findPresetFitnessFormula(exercise: FitnessExercise): FitnessCalorieFormula | null {
  const normalized = normalizeExerciseName(exercise.name);

  if (!normalized) {
    return null;
  }

  const matched = PRESET_FORMULAS.find(
    (formula) =>
      formula.exerciseType === exercise.exerciseType &&
      formula.keywords.some((keyword) => normalized.includes(keyword)),
  );

  if (!matched) {
    return null;
  }

  return {
    normalizedName: matched.normalizedName,
    displayName: matched.displayName,
    exerciseType: matched.exerciseType,
    metValue: matched.metValue,
    secondsPerRep: matched.secondsPerRep,
    restSecondsPerSet: matched.restSecondsPerSet,
    baseMinutes: matched.baseMinutes,
    notes: matched.notes,
    source: matched.source,
    createdAt: new Date(0).toISOString(),
    updatedAt: new Date(0).toISOString(),
  };
}

export function getGenericFallbackFormula(exerciseType: FitnessExerciseType) {
  return GENERIC_FALLBACK_FORMULAS[exerciseType];
}

export function combineFitnessEstimate(exercises: FitnessExercise[]) {
  const resolved = exercises.filter(
    (exercise) => exercise.caloriesLow !== null && exercise.caloriesHigh !== null,
  );

  if (resolved.length === 0) {
    return null;
  }

  return {
    low: resolved.reduce((sum, item) => sum + (item.caloriesLow ?? 0), 0),
    high: resolved.reduce((sum, item) => sum + (item.caloriesHigh ?? 0), 0),
  };
}

export function normalizeEstimateMethod(value: string | null | undefined): EstimateMethod {
  if (value === "ai" || value === "formula") {
    return value;
  }

  return "heuristic";
}

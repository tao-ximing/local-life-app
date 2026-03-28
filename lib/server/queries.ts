import { format, parse, parseISO } from "date-fns";
import { randomUUID } from "node:crypto";

import { buildCalendarDays, getCycleAnchorDate, getCycleStatusLabel } from "@/lib/date";
import { formatMonthLabel, type Language } from "@/lib/i18n";
import { query, withClient } from "@/lib/server/db";
import type {
  CalorieEstimate,
  CycleSettings,
  DailyRecordDetail,
  DiaryEntry,
  DietLog,
  EntryMediaItem,
  EntryType,
  FitnessCalorieFormula,
  FitnessCalorieFormulaInput,
  FitnessExerciseType,
  FitnessLog,
  PeriodLog,
  Profile,
  TodoItem,
  UploadedFileItem,
  WeatherSnapshot,
} from "@/lib/types";

function ensureDateShape(value: string | Date) {
  if (value instanceof Date) {
    return format(value, "yyyy-MM-dd");
  }

  return format(parseISO(value), "yyyy-MM-dd");
}

function mapEstimate(
  low: number | null,
  high: number | null,
  summary: string,
  method: string | null,
  updatedAt?: string | Date | null,
): CalorieEstimate | null {
  if (low === null && high === null && !summary && !method) {
    return null;
  }

  return {
    low,
    high,
    summary,
    method: method as CalorieEstimate["method"],
    updatedAt: updatedAt ? new Date(updatedAt).toISOString() : null,
  };
}

async function touchDailyRecord(recordDate: string) {
  await query(
    `
      INSERT INTO daily_records (record_date, updated_at)
      VALUES ($1, NOW())
      ON CONFLICT (record_date)
      DO UPDATE SET updated_at = NOW()
    `,
    [recordDate],
  );
}

export async function getProfile(): Promise<Profile> {
  const { rows } = await query<{
    nickname: string;
    birthday: string | Date | null;
    height_cm: number | null;
    weight_kg: string | null;
    city: string | null;
  }>("SELECT nickname, birthday, height_cm, weight_kg, city FROM profiles WHERE id = 1");
  const row = rows[0];

  return {
    nickname: row?.nickname ?? "Mori",
    birthday: row?.birthday ? ensureDateShape(row.birthday) : null,
    heightCm: row?.height_cm ?? null,
    weightKg: row?.weight_kg ? Number(row.weight_kg) : null,
    city: row?.city ?? "Melbourne",
  };
}

export async function saveProfile(input: Profile) {
  await query(
    `
      INSERT INTO profiles (id, nickname, birthday, height_cm, weight_kg, city, updated_at)
      VALUES (1, $1, $2, $3, $4, $5, NOW())
      ON CONFLICT (id)
      DO UPDATE SET
        nickname = EXCLUDED.nickname,
        birthday = EXCLUDED.birthday,
        height_cm = EXCLUDED.height_cm,
        weight_kg = EXCLUDED.weight_kg,
        city = EXCLUDED.city,
        updated_at = NOW()
    `,
    [input.nickname, input.birthday, input.heightCm, input.weightKg, input.city || "Melbourne"],
  );
}

export async function getCycleSettings(): Promise<CycleSettings> {
  const { rows } = await query<{
    cycle_length: number;
    period_length: number;
    last_period_start: string | Date;
  }>("SELECT cycle_length, period_length, last_period_start FROM cycle_settings WHERE id = 1");
  const row = rows[0];

  return {
    cycleLength: row?.cycle_length ?? 28,
    periodLength: row?.period_length ?? 5,
    lastPeriodStart: row?.last_period_start
      ? ensureDateShape(row.last_period_start)
      : format(new Date(), "yyyy-MM-dd"),
  };
}

export async function saveCycleSettings(input: CycleSettings) {
  await query(
    `
      INSERT INTO cycle_settings (id, cycle_length, period_length, last_period_start, updated_at)
      VALUES (1, $1, $2, $3, NOW())
      ON CONFLICT (id)
      DO UPDATE SET
        cycle_length = EXCLUDED.cycle_length,
        period_length = EXCLUDED.period_length,
        last_period_start = EXCLUDED.last_period_start,
        updated_at = NOW()
    `,
    [input.cycleLength, input.periodLength, input.lastPeriodStart],
  );
}

export async function listPeriodLogs(): Promise<PeriodLog[]> {
  const { rows } = await query<{
    id: string;
    start_date: string | Date;
    end_date: string | Date;
    created_at: string | Date;
  }>(
    `
      SELECT id, start_date, end_date, created_at
      FROM period_logs
      ORDER BY start_date DESC, created_at DESC
    `,
  );

  return rows.map((row) => ({
    id: row.id,
    startDate: ensureDateShape(row.start_date),
    endDate: ensureDateShape(row.end_date),
    createdAt: new Date(row.created_at).toISOString(),
  }));
}

export async function createPeriodLog(input: Pick<PeriodLog, "startDate" | "endDate">) {
  const id = randomUUID();
  const { rows } = await query<{
    id: string;
    start_date: string | Date;
    end_date: string | Date;
    created_at: string | Date;
  }>(
    `
      INSERT INTO period_logs (id, start_date, end_date, updated_at)
      VALUES ($1, $2, $3, NOW())
      RETURNING id, start_date, end_date, created_at
    `,
    [id, input.startDate, input.endDate],
  );
  const row = rows[0];

  return {
    id: row.id,
    startDate: ensureDateShape(row.start_date),
    endDate: ensureDateShape(row.end_date),
    createdAt: new Date(row.created_at).toISOString(),
  };
}

export async function updatePeriodLog(id: string, input: Pick<PeriodLog, "startDate" | "endDate">) {
  const { rows } = await query<{
    id: string;
    start_date: string | Date;
    end_date: string | Date;
    created_at: string | Date;
  }>(
    `
      UPDATE period_logs
      SET start_date = $2, end_date = $3, updated_at = NOW()
      WHERE id = $1
      RETURNING id, start_date, end_date, created_at
    `,
    [id, input.startDate, input.endDate],
  );
  const row = rows[0];

  return {
    id: row.id,
    startDate: ensureDateShape(row.start_date),
    endDate: ensureDateShape(row.end_date),
    createdAt: new Date(row.created_at).toISOString(),
  };
}

export async function deletePeriodLog(id: string) {
  await query("DELETE FROM period_logs WHERE id = $1", [id]);
}

export async function getCalendarSnapshot(monthKey: string, lang: Language = "en") {
  const [cycleSettings, periodLogs] = await Promise.all([getCycleSettings(), listPeriodLogs()]);
  const monthStart = parse(`${monthKey}-01`, "yyyy-MM-dd", new Date());
  const monthEnd = format(new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0), "yyyy-MM-dd");
  const { rows } = await query<{ record_date: string | Date }>(
    `
      SELECT record_date
      FROM daily_records
      WHERE record_date BETWEEN $1 AND $2
      ORDER BY record_date ASC
    `,
    [format(monthStart, "yyyy-MM-dd"), monthEnd],
  );
  const effectiveCycleSettings = {
    ...cycleSettings,
    lastPeriodStart: getCycleAnchorDate(cycleSettings, periodLogs),
  };

  return {
    monthKey,
    monthLabel: formatMonthLabel(monthStart, lang),
    cycleSettings: effectiveCycleSettings,
    cycleStatus: getCycleStatusLabel(effectiveCycleSettings, lang),
    days: buildCalendarDays(
      monthKey,
      rows.map((row) => ensureDateShape(row.record_date)),
      effectiveCycleSettings,
      periodLogs,
    ),
  };
}

export async function getDiary(recordDate: string): Promise<DiaryEntry | null> {
  const { rows } = await query<{
    record_date: string | Date;
    title: string;
    content: string;
    mood: string;
    status_tags: string[];
  }>(
    `
      SELECT record_date, title, content, mood, status_tags
      FROM diary_entries
      WHERE record_date = $1
    `,
    [recordDate],
  );
  const row = rows[0];

  if (!row) {
    return null;
  }

  return {
    recordDate: ensureDateShape(row.record_date),
    title: row.title,
    content: row.content,
    mood: row.mood,
    tags: Array.isArray(row.status_tags) ? row.status_tags : [],
  };
}

export async function saveDiary(
  recordDate: string,
  input: Pick<DiaryEntry, "title" | "content" | "mood" | "tags">,
) {
  await touchDailyRecord(recordDate);
  await query(
    `
      INSERT INTO diary_entries (record_date, title, content, mood, status_tags, updated_at)
      VALUES ($1, $2, $3, $4, $5::jsonb, NOW())
      ON CONFLICT (record_date)
      DO UPDATE SET
        title = EXCLUDED.title,
        content = EXCLUDED.content,
        mood = EXCLUDED.mood,
        status_tags = EXCLUDED.status_tags,
        updated_at = NOW()
    `,
    [recordDate, input.title, input.content, input.mood, JSON.stringify(input.tags)],
  );
}

export async function getDiet(recordDate: string): Promise<DietLog | null> {
  const { rows } = await query<{
    record_date: string | Date;
    breakfast: string;
    lunch: string;
    dinner: string;
    snacks: string;
    notes: string;
    calorie_low: number | null;
    calorie_high: number | null;
    calorie_summary: string;
    calorie_method: string | null;
    calorie_updated_at: string | Date | null;
  }>(
    `
      SELECT
        record_date,
        breakfast,
        lunch,
        dinner,
        snacks,
        notes,
        calorie_low,
        calorie_high,
        calorie_summary,
        calorie_method,
        calorie_updated_at
      FROM diet_logs
      WHERE record_date = $1
    `,
    [recordDate],
  );
  const row = rows[0];

  if (!row) {
    return null;
  }

  return {
    recordDate: ensureDateShape(row.record_date),
    breakfast: row.breakfast,
    lunch: row.lunch,
    dinner: row.dinner,
    snacks: row.snacks,
    notes: row.notes,
    calorieEstimate: mapEstimate(
      row.calorie_low,
      row.calorie_high,
      row.calorie_summary,
      row.calorie_method,
      row.calorie_updated_at,
    ),
  };
}

export async function saveDiet(
  recordDate: string,
  input: Omit<DietLog, "recordDate">,
) {
  await touchDailyRecord(recordDate);
  await query(
    `
      INSERT INTO diet_logs (
        record_date,
        breakfast,
        lunch,
        dinner,
        snacks,
        notes,
        calorie_low,
        calorie_high,
        calorie_summary,
        calorie_method,
        calorie_updated_at,
        updated_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW())
      ON CONFLICT (record_date)
      DO UPDATE SET
        breakfast = EXCLUDED.breakfast,
        lunch = EXCLUDED.lunch,
        dinner = EXCLUDED.dinner,
        snacks = EXCLUDED.snacks,
        notes = EXCLUDED.notes,
        calorie_low = EXCLUDED.calorie_low,
        calorie_high = EXCLUDED.calorie_high,
        calorie_summary = EXCLUDED.calorie_summary,
        calorie_method = EXCLUDED.calorie_method,
        calorie_updated_at = EXCLUDED.calorie_updated_at,
        updated_at = NOW()
    `,
    [
      recordDate,
      input.breakfast,
      input.lunch,
      input.dinner,
      input.snacks,
      input.notes,
      input.calorieEstimate?.low ?? null,
      input.calorieEstimate?.high ?? null,
      input.calorieEstimate?.summary ?? "",
      input.calorieEstimate?.method ?? null,
      input.calorieEstimate ? new Date() : null,
    ],
  );
}

export async function getFitness(recordDate: string): Promise<FitnessLog | null> {
  const [logResult, exerciseResult] = await Promise.all([
    query<{
      record_date: string | Date;
      summary: string;
      notes: string;
      calorie_low: number | null;
      calorie_high: number | null;
      calorie_summary: string;
      calorie_method: string | null;
      calorie_updated_at: string | Date | null;
    }>(
      `
        SELECT
          record_date,
          summary,
          notes,
          calorie_low,
          calorie_high,
          calorie_summary,
          calorie_method,
          calorie_updated_at
        FROM fitness_logs
        WHERE record_date = $1
      `,
      [recordDate],
    ),
    query<{
      id: string;
      name: string;
      exercise_type: FitnessExerciseType | null;
      repetitions: number | null;
      sets: number | null;
      duration_minutes: number | null;
      weight_kg: string | null;
      duration_seconds: number | null;
      calories_low: number | null;
      calories_high: number | null;
      sort_order: number;
    }>(
      `
        SELECT id, name, exercise_type, repetitions, sets, duration_minutes, weight_kg, duration_seconds, calories_low, calories_high, sort_order
        FROM fitness_exercises
        WHERE record_date = $1
        ORDER BY sort_order ASC, created_at ASC
      `,
      [recordDate],
    ),
  ]);

  const row = logResult.rows[0];

  if (!row && exerciseResult.rows.length === 0) {
    return null;
  }

  return {
    recordDate,
    summary: row?.summary ?? "",
    notes: row?.notes ?? "",
    calorieEstimate: mapEstimate(
      row?.calorie_low ?? null,
      row?.calorie_high ?? null,
      row?.calorie_summary ?? "",
      row?.calorie_method ?? null,
      row?.calorie_updated_at ?? null,
    ),
    exercises: exerciseResult.rows.map((item) => ({
      id: item.id,
      name: item.name,
      exerciseType:
        item.exercise_type === "cardio" || item.exercise_type === "strength" ? item.exercise_type : "strength",
      repetitions: item.repetitions,
      sets: item.sets,
      durationMinutes: item.duration_minutes,
      weightKg: item.weight_kg ?? null,
      durationSeconds: item.duration_seconds ?? null,
      caloriesLow: item.calories_low,
      caloriesHigh: item.calories_high,
    })),
  };
}

export async function saveFitness(
  recordDate: string,
  input: Omit<FitnessLog, "recordDate">,
) {
  await touchDailyRecord(recordDate);

  await withClient(async (client) => {
    await client.query("BEGIN");

    try {
      await client.query(
        `
          INSERT INTO fitness_logs (
            record_date,
            summary,
            notes,
            calorie_low,
            calorie_high,
            calorie_summary,
            calorie_method,
            calorie_updated_at,
            updated_at
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
          ON CONFLICT (record_date)
          DO UPDATE SET
            summary = EXCLUDED.summary,
            notes = EXCLUDED.notes,
            calorie_low = EXCLUDED.calorie_low,
            calorie_high = EXCLUDED.calorie_high,
            calorie_summary = EXCLUDED.calorie_summary,
            calorie_method = EXCLUDED.calorie_method,
            calorie_updated_at = EXCLUDED.calorie_updated_at,
            updated_at = NOW()
        `,
        [
          recordDate,
          input.summary,
          input.notes,
          input.calorieEstimate?.low ?? null,
          input.calorieEstimate?.high ?? null,
          input.calorieEstimate?.summary ?? "",
          input.calorieEstimate?.method ?? null,
          input.calorieEstimate ? new Date() : null,
        ],
      );

      await client.query("DELETE FROM fitness_exercises WHERE record_date = $1", [recordDate]);

      for (const [index, exercise] of input.exercises.entries()) {
        if (!exercise.name.trim()) {
          continue;
        }

        await client.query(
          `
            INSERT INTO fitness_exercises (
              id,
              record_date,
              name,
              exercise_type,
              repetitions,
              sets,
              duration_minutes,
              weight_kg,
              duration_seconds,
              calories_low,
              calories_high,
              sort_order
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
          `,
          [
            randomUUID(),
            recordDate,
            exercise.name.trim(),
            exercise.exerciseType,
            exercise.repetitions,
            exercise.sets,
            exercise.durationMinutes,
            exercise.weightKg || null,
            exercise.durationSeconds,
            exercise.caloriesLow,
            exercise.caloriesHigh,
            index,
          ],
        );
      }

      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  });
}

export async function getFitnessCalorieFormulas(
  items: Array<{ normalizedName: string; exerciseType: FitnessExerciseType }>,
): Promise<FitnessCalorieFormula[]> {
  const uniqueItems = Array.from(
    new Map(items.map((item) => [`${item.exerciseType}:${item.normalizedName}`, item] as const)).values(),
  );

  if (uniqueItems.length === 0) {
    return [];
  }

  const values = uniqueItems.flatMap((item) => [item.normalizedName, item.exerciseType]);
  const conditions = uniqueItems
    .map(
      (_, index) =>
        `(normalized_name = $${index * 2 + 1} AND exercise_type = $${index * 2 + 2})`,
    )
    .join(" OR ");

  const { rows } = await query<{
    normalized_name: string;
    exercise_type: FitnessExerciseType;
    display_name: string;
    met_value: string;
    seconds_per_rep: string | null;
    rest_seconds_per_set: string | null;
    base_minutes: string | null;
    notes: string;
    source: "ai" | "preset";
    created_at: string | Date;
    updated_at: string | Date;
  }>(
    `
      SELECT
        normalized_name,
        exercise_type,
        display_name,
        met_value,
        seconds_per_rep,
        rest_seconds_per_set,
        base_minutes,
        notes,
        source,
        created_at,
        updated_at
      FROM fitness_calorie_formulas
      WHERE ${conditions}
    `,
    values,
  );

  return rows.map((row) => ({
    normalizedName: row.normalized_name,
    displayName: row.display_name,
    exerciseType: row.exercise_type,
    metValue: Number(row.met_value),
    secondsPerRep: row.seconds_per_rep === null ? null : Number(row.seconds_per_rep),
    restSecondsPerSet: row.rest_seconds_per_set === null ? null : Number(row.rest_seconds_per_set),
    baseMinutes: row.base_minutes === null ? null : Number(row.base_minutes),
    notes: row.notes,
    source: row.source,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  }));
}

export async function saveFitnessCalorieFormulas(formulas: FitnessCalorieFormulaInput[]) {
  if (formulas.length === 0) {
    return;
  }

  await withClient(async (client) => {
    await client.query("BEGIN");

    try {
      for (const formula of formulas) {
        await client.query(
          `
            INSERT INTO fitness_calorie_formulas (
              normalized_name,
              exercise_type,
              display_name,
              met_value,
              seconds_per_rep,
              rest_seconds_per_set,
              base_minutes,
              notes,
              source,
              created_at,
              updated_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW(), NOW())
            ON CONFLICT (normalized_name, exercise_type)
            DO UPDATE SET
              display_name = EXCLUDED.display_name,
              met_value = EXCLUDED.met_value,
              seconds_per_rep = EXCLUDED.seconds_per_rep,
              rest_seconds_per_set = EXCLUDED.rest_seconds_per_set,
              base_minutes = EXCLUDED.base_minutes,
              notes = EXCLUDED.notes,
              source = EXCLUDED.source,
              updated_at = NOW()
          `,
          [
            formula.normalizedName,
            formula.exerciseType,
            formula.displayName,
            formula.metValue,
            formula.secondsPerRep,
            formula.restSecondsPerSet,
            formula.baseMinutes,
            formula.notes,
            formula.source,
          ],
        );
      }

      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  });
}

export async function getGlobalTodos(): Promise<TodoItem[]> {
  const { rows } = await query<{
    id: string;
    title: string;
    details: string;
    completed: boolean;
    sort_order: number;
  }>(
    `
      SELECT id, title, details, completed, sort_order
      FROM global_todo_items
      ORDER BY sort_order ASC, created_at ASC
    `,
  );

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    details: row.details,
    completed: row.completed,
    sortOrder: row.sort_order,
  }));
}

export async function saveGlobalTodos(items: Array<Pick<TodoItem, "id" | "title" | "details" | "completed">>) {
  await withClient(async (client) => {
    await client.query("BEGIN");

    try {
      await client.query("DELETE FROM global_todo_items");

      for (const [index, item] of items.entries()) {
        if (!item.title.trim() && !item.details.trim()) {
          continue;
        }

        await client.query(
          `
            INSERT INTO global_todo_items (id, title, details, completed, sort_order, updated_at)
            VALUES ($1, $2, $3, $4, $5, NOW())
          `,
          [item.id || randomUUID(), item.title.trim(), item.details.trim(), item.completed, index],
        );
      }

      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  });
}

export async function getDailyRecord(recordDate: string): Promise<DailyRecordDetail> {
  const [diary, diet, fitness] = await Promise.all([
    getDiary(recordDate),
    getDiet(recordDate),
    getFitness(recordDate),
  ]);

  return {
    date: recordDate,
    diary,
    diet,
    fitness,
  };
}

export async function exportDailyRecords(
  from: string,
  to: string,
  include: { diary: boolean; diet: boolean; fitness: boolean },
): Promise<DailyRecordDetail[]> {
  const { rows } = await query<{ record_date: string | Date }>(
    `
      SELECT record_date
      FROM daily_records
      WHERE record_date BETWEEN $1 AND $2
      ORDER BY record_date ASC
    `,
    [from, to],
  );

  const results: DailyRecordDetail[] = [];

  for (const row of rows) {
    const date = ensureDateShape(row.record_date);
    const [diary, diet, fitness] = await Promise.all([
      include.diary ? getDiary(date) : Promise.resolve(null),
      include.diet ? getDiet(date) : Promise.resolve(null),
      include.fitness ? getFitness(date) : Promise.resolve(null),
    ]);

    if (diary || diet || fitness) {
      results.push({ date, diary, diet, fitness });
    }
  }

  return results;
}

export async function getWeatherSnapshot(): Promise<WeatherSnapshot | null> {
  const { rows } = await query<{
    city: string;
    weather_date: string | Date;
    summary: string;
    temperature_low: string | null;
    temperature_high: string | null;
    source: string;
    updated_at: string | Date;
  }>(
    `
      SELECT city, weather_date, summary, temperature_low, temperature_high, source, updated_at
      FROM weather_snapshots
      ORDER BY weather_date DESC
      LIMIT 1
    `,
  );
  const row = rows[0];

  if (!row) {
    return null;
  }

  return {
    city: row.city,
    weatherDate: ensureDateShape(row.weather_date),
    summary: row.summary,
    temperatureLow: row.temperature_low ? Number(row.temperature_low) : null,
    temperatureHigh: row.temperature_high ? Number(row.temperature_high) : null,
    source: row.source,
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

export async function saveWeatherSnapshot(input: WeatherSnapshot) {
  await query(
    `
      INSERT INTO weather_snapshots (
        weather_date,
        city,
        summary,
        temperature_low,
        temperature_high,
        source,
        updated_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, NOW())
      ON CONFLICT (weather_date)
      DO UPDATE SET
        city = EXCLUDED.city,
        summary = EXCLUDED.summary,
        temperature_low = EXCLUDED.temperature_low,
        temperature_high = EXCLUDED.temperature_high,
        source = EXCLUDED.source,
        updated_at = NOW()
    `,
    [
      input.weatherDate,
      input.city,
      input.summary,
      input.temperatureLow,
      input.temperatureHigh,
      input.source,
    ],
  );
}

export async function listUploadedFiles(): Promise<UploadedFileItem[]> {
  const { rows } = await query<{
    id: string;
    original_name: string;
    stored_name: string;
    relative_path: string;
    mime_type: string;
    file_size: string;
    created_at: string;
  }>(
    `
      SELECT id, original_name, stored_name, relative_path, mime_type, file_size, created_at
      FROM uploaded_files
      WHERE bucket = 'files'
      ORDER BY created_at DESC
    `,
  );

  return rows.map((row) => ({
    id: row.id,
    originalName: row.original_name,
    storedName: row.stored_name,
    relativePath: row.relative_path,
    mimeType: row.mime_type,
    fileSize: Number(row.file_size),
    createdAt: new Date(row.created_at).toISOString(),
  }));
}

export async function listEntryMedia(
  recordDate: string,
  entryType: EntryType,
): Promise<EntryMediaItem[]> {
  const { rows } = await query<{
    id: string;
    original_name: string;
    stored_name: string;
    relative_path: string;
    mime_type: string;
    file_size: string;
    created_at: string | Date;
    record_date: string | Date;
    entry_type: EntryType;
  }>(
    `
      SELECT id, original_name, stored_name, relative_path, mime_type, file_size, created_at, record_date, entry_type
      FROM uploaded_files
      WHERE bucket = 'entry' AND record_date = $1 AND entry_type = $2
      ORDER BY created_at DESC
    `,
    [recordDate, entryType],
  );

  return rows.map((row) => ({
    id: row.id,
    originalName: row.original_name,
    storedName: row.stored_name,
    relativePath: row.relative_path,
    mimeType: row.mime_type,
    fileSize: Number(row.file_size),
    createdAt: new Date(row.created_at).toISOString(),
    recordDate: ensureDateShape(row.record_date),
    entryType: row.entry_type,
  }));
}

export async function saveUploadedFile(
  input: Omit<UploadedFileItem, "createdAt"> & {
    bucket?: "files" | "entry";
    recordDate?: string | null;
    entryType?: EntryType | null;
  },
) {
  await query(
    `
      INSERT INTO uploaded_files (
        id,
        original_name,
        stored_name,
        relative_path,
        mime_type,
        file_size,
        bucket,
        record_date,
        entry_type
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
    `,
    [
      input.id,
      input.originalName,
      input.storedName,
      input.relativePath,
      input.mimeType,
      input.fileSize,
      input.bucket ?? "files",
      input.recordDate ?? null,
      input.entryType ?? null,
    ],
  );
}

export async function getUploadedFile(id: string): Promise<UploadedFileItem | null> {
  const { rows } = await query<{
    id: string;
    original_name: string;
    stored_name: string;
    relative_path: string;
    mime_type: string;
    file_size: string;
    created_at: string | Date;
  }>(
    `
      SELECT id, original_name, stored_name, relative_path, mime_type, file_size, created_at
      FROM uploaded_files
      WHERE id = $1
    `,
    [id],
  );
  const row = rows[0];

  if (!row) {
    return null;
  }

  return {
    id: row.id,
    originalName: row.original_name,
    storedName: row.stored_name,
    relativePath: row.relative_path,
    mimeType: row.mime_type,
    fileSize: Number(row.file_size),
    createdAt: new Date(row.created_at).toISOString(),
  };
}

export async function deleteUploadedFile(id: string) {
  await query("DELETE FROM uploaded_files WHERE id = $1", [id]);
}

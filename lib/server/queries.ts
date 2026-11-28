import { format, parseISO } from "date-fns";
import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";

import {
  addDaysToKey,
  buildCalendarDays,
  diffInCalendarDays,
  getCalendarGridRange,
  getCycleAnchorDate,
  getCycleStatusLabel,
  todayKey,
} from "@/lib/date";
import { formatMonthLabel, type Language } from "@/lib/i18n";
import { MAX_PERIOD_DAYS } from "@/lib/validation";
import { query, type Runner, withClient, withSnapshot, withTransaction } from "@/lib/server/db";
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

// daily_records is only the FK parent for the per-day tables; it is written in
// the same transaction as the child row. Whether a day "has a record" is decided
// by ENTRY_KINDS_SQL below, never by the mere presence of a daily_records row.
async function touchDailyRecord(client: PoolClient, recordDate: string) {
  await client.query(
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
  }>("SELECT nickname, birthday, height_cm, weight_kg FROM profiles WHERE id = 1");
  const row = rows[0];

  return {
    nickname: row?.nickname ?? "Mori",
    birthday: row?.birthday ? ensureDateShape(row.birthday) : null,
    heightCm: row?.height_cm ?? null,
    weightKg: row?.weight_kg ? Number(row.weight_kg) : null,
  };
}

export async function saveProfile(input: Profile) {
  await query(
    `
      INSERT INTO profiles (id, nickname, birthday, height_cm, weight_kg, updated_at)
      VALUES (1, $1, $2, $3, $4, NOW())
      ON CONFLICT (id)
      DO UPDATE SET
        nickname = EXCLUDED.nickname,
        birthday = EXCLUDED.birthday,
        height_cm = EXCLUDED.height_cm,
        weight_kg = EXCLUDED.weight_kg,
        updated_at = NOW()
    `,
    [input.nickname, input.birthday, input.heightCm, input.weightKg],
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
      : todayKey(),
  };
}

/** Cycle settings with the anchor replaced by the latest recorded period, if any. */
export async function getEffectiveCycleSettings() {
  const [cycleSettings, periodLogs] = await Promise.all([getCycleSettings(), listPeriodLogs()]);

  return {
    settings: { ...cycleSettings, lastPeriodStart: getCycleAnchorDate(cycleSettings, periodLogs) },
    periodLogs,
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

type PeriodRow = { id: string; start_date: string | Date; end_date: string | Date; created_at: string | Date };

const toPeriodLog = (row: PeriodRow): PeriodLog => ({
  id: row.id,
  startDate: ensureDateShape(row.start_date),
  endDate: ensureDateShape(row.end_date),
  createdAt: new Date(row.created_at).toISOString(),
});

/**
 * Keeps period_logs as separate, non-touching ranges: overlapping or adjacent
 * ranges are merged into the earliest one. A merged range longer than
 * MAX_PERIOD_DAYS throws PeriodTooLongError (the caller's transaction rolls back).
 * Call with period_logs locked.
 */
async function normalizePeriodLogs(client: PoolClient) {
  const { rows } = await client.query<PeriodRow>(
    "SELECT id, start_date, end_date, created_at FROM period_logs ORDER BY start_date, created_at",
  );
  let current: { id: string; start: string; end: string; changed: boolean } | null = null;

  const flush = async () => {
    if (current?.changed) {
      if (diffInCalendarDays(current.end, current.start) >= MAX_PERIOD_DAYS) {
        throw new PeriodTooLongError();
      }

      await client.query("UPDATE period_logs SET end_date = $2, updated_at = NOW() WHERE id = $1", [current.id, current.end]);
    }
  };

  for (const row of rows) {
    const start = ensureDateShape(row.start_date);
    const end = ensureDateShape(row.end_date);

    if (current && start <= addDaysToKey(current.end, 1)) {
      if (end > current.end) {
        current.end = end;
        current.changed = true;
      }

      await client.query("DELETE FROM period_logs WHERE id = $1", [row.id]);
      continue;
    }

    await flush();
    current = { id: row.id, start, end, changed: false };
  }

  await flush();
}

async function lockPeriodLogs(client: PoolClient) {
  // Single user, rare writes: serialise period changes so two taps can't interleave.
  await client.query("LOCK TABLE period_logs IN SHARE ROW EXCLUSIVE MODE");
}

/** The stored range covering `date` (after normalising there is at most one). */
async function periodContaining(client: PoolClient, date: string) {
  const { rows } = await client.query<PeriodRow>(
    "SELECT id, start_date, end_date, created_at FROM period_logs WHERE start_date <= $1 AND end_date >= $1",
    [date],
  );
  return rows[0] ? toPeriodLog(rows[0]) : null;
}

/** Adds a range, merging it with any range it overlaps or touches. */
export async function createPeriodLog(input: Pick<PeriodLog, "startDate" | "endDate">) {
  return withTransaction(async (client) => {
    await lockPeriodLogs(client);
    await client.query("INSERT INTO period_logs (id, start_date, end_date, updated_at) VALUES ($1, $2, $3, NOW())", [
      randomUUID(),
      input.startDate,
      input.endDate,
    ]);
    await normalizePeriodLogs(client);
    return (await periodContaining(client, input.startDate))!;
  });
}

/** Changes a range, merging it with any range it now overlaps or touches. Null if it no longer exists. */
export async function updatePeriodLog(id: string, input: Pick<PeriodLog, "startDate" | "endDate">) {
  return withTransaction(async (client) => {
    await lockPeriodLogs(client);
    const { rowCount } = await client.query(
      "UPDATE period_logs SET start_date = $2, end_date = $3, updated_at = NOW() WHERE id = $1",
      [id, input.startDate, input.endDate],
    );

    if (!rowCount) {
      return null;
    }

    await normalizePeriodLogs(client);
    return periodContaining(client, input.startDate);
  });
}

export async function deletePeriodLog(id: string) {
  await query("DELETE FROM period_logs WHERE id = $1", [id]);
}

export class PeriodTooLongError extends Error {}

/**
 * Marks or unmarks one day as a period day, keeping period_logs as non-touching
 * ranges: marking a day next to a range extends it (and joins two ranges it
 * bridges); unmarking shortens a range or splits it in two. A result longer
 * than MAX_PERIOD_DAYS is refused with PeriodTooLongError.
 */
export async function setPeriodDay(date: string, on: boolean) {
  await withTransaction(async (client) => {
    await lockPeriodLogs(client);
    // Older data may still hold overlapping ranges; merge them first so the
    // logic below sees at most one range per day.
    await normalizePeriodLogs(client);
    const { rows } = await client.query<{ id: string; start_date: string | Date; end_date: string | Date }>(
      `
        SELECT id, start_date, end_date
        FROM period_logs
        WHERE start_date <= ($1::date + 1) AND end_date >= ($1::date - 1)
        ORDER BY start_date
      `,
      [date],
    );
    const ranges = rows.map((row) => ({
      id: row.id,
      start: ensureDateShape(row.start_date),
      end: ensureDateShape(row.end_date),
    }));
    const containing = ranges.find((range) => range.start <= date && date <= range.end);
    const tooLong = (start: string, end: string) => diffInCalendarDays(end, start) >= MAX_PERIOD_DAYS;

    if (on) {
      if (containing) {
        return;
      }

      const before = ranges.find((range) => range.end === addDaysToKey(date, -1));
      const after = ranges.find((range) => range.start === addDaysToKey(date, 1));

      if (before && after) {
        if (tooLong(before.start, after.end)) throw new PeriodTooLongError();
        await client.query("UPDATE period_logs SET end_date = $2, updated_at = NOW() WHERE id = $1", [before.id, after.end]);
        await client.query("DELETE FROM period_logs WHERE id = $1", [after.id]);
      } else if (before) {
        if (tooLong(before.start, date)) throw new PeriodTooLongError();
        await client.query("UPDATE period_logs SET end_date = $2, updated_at = NOW() WHERE id = $1", [before.id, date]);
      } else if (after) {
        if (tooLong(date, after.end)) throw new PeriodTooLongError();
        await client.query("UPDATE period_logs SET start_date = $2, updated_at = NOW() WHERE id = $1", [after.id, date]);
      } else {
        await client.query(
          "INSERT INTO period_logs (id, start_date, end_date, updated_at) VALUES ($1, $2, $2, NOW())",
          [randomUUID(), date],
        );
      }

      return;
    }

    if (!containing) {
      return;
    }

    if (containing.start === date && containing.end === date) {
      await client.query("DELETE FROM period_logs WHERE id = $1", [containing.id]);
    } else if (containing.start === date) {
      await client.query("UPDATE period_logs SET start_date = $2, updated_at = NOW() WHERE id = $1", [containing.id, addDaysToKey(date, 1)]);
    } else if (containing.end === date) {
      await client.query("UPDATE period_logs SET end_date = $2, updated_at = NOW() WHERE id = $1", [containing.id, addDaysToKey(date, -1)]);
    } else {
      await client.query("UPDATE period_logs SET end_date = $2, updated_at = NOW() WHERE id = $1", [containing.id, addDaysToKey(date, -1)]);
      await client.query(
        "INSERT INTO period_logs (id, start_date, end_date, updated_at) VALUES ($1, $2, $3, NOW())",
        [randomUUID(), addDaysToKey(date, 1), containing.end],
      );
    }
  });
}

// The single definition of "this day has a record", per entry type:
//   content – diary title/content/mood/tags, any diet field, fitness summary/notes
//             or at least one exercise (text counts only if it has a non-space char)
//   media   – an entry photo attached to that type
// Calendar dots, the daily aggregate and export all derive from this query.
const ENTRY_KINDS_SQL = `
  SELECT record_date, 'diary' AS kind, 'content' AS source FROM diary_entries
  WHERE record_date BETWEEN $1 AND $2
    AND (
      title ~ '\\S' OR content ~ '\\S' OR mood ~ '\\S'
      OR (jsonb_typeof(status_tags) = 'array' AND jsonb_array_length(status_tags) > 0)
    )
  UNION
  SELECT record_date, 'diet', 'content' FROM diet_logs
  WHERE record_date BETWEEN $1 AND $2
    AND (breakfast ~ '\\S' OR lunch ~ '\\S' OR dinner ~ '\\S' OR snacks ~ '\\S' OR notes ~ '\\S')
  UNION
  SELECT record_date, 'fitness', 'content' FROM fitness_logs
  WHERE record_date BETWEEN $1 AND $2 AND (summary ~ '\\S' OR notes ~ '\\S')
  UNION
  SELECT record_date, 'fitness', 'content' FROM fitness_exercises
  WHERE record_date BETWEEN $1 AND $2
  UNION
  SELECT record_date, entry_type, 'media' FROM uploaded_files
  WHERE bucket = 'entry' AND record_date BETWEEN $1 AND $2
`;

const ALL_ENTRY_TYPES: EntryType[] = ["diary", "diet", "fitness"];

export async function listEntryDates(
  from: string,
  to: string,
  kinds: EntryType[] = ALL_ENTRY_TYPES,
  run: Runner = query,
) {
  const { rows } = await run<{ record_date: string | Date }>(
    `
      SELECT DISTINCT record_date
      FROM (${ENTRY_KINDS_SQL}) AS entry_kinds
      WHERE kind = ANY($3::text[])
      ORDER BY record_date ASC
    `,
    [from, to, kinds],
  );

  return rows.map((row) => ensureDateShape(row.record_date));
}

async function getContentKinds(recordDate: string, run: Runner = query) {
  const { rows } = await run<{ kind: EntryType }>(
    `SELECT DISTINCT kind FROM (${ENTRY_KINDS_SQL}) AS entry_kinds WHERE source = 'content'`,
    [recordDate, recordDate],
  );

  return new Set(rows.map((row) => row.kind));
}

export async function getCalendarSnapshot(monthKey: string, lang: Language = "en") {
  const [{ settings, periodLogs }, grid] = await Promise.all([
    getEffectiveCycleSettings(),
    Promise.resolve(getCalendarGridRange(monthKey)),
  ]);
  const markedDates = await listEntryDates(grid.start, grid.end);

  return {
    monthKey,
    monthLabel: formatMonthLabel(parseISO(`${monthKey}-01`), lang),
    cycleSettings: settings,
    cycleStatus: getCycleStatusLabel(settings, lang),
    days: buildCalendarDays(monthKey, markedDates, settings, periodLogs),
  };
}

export async function getDiary(recordDate: string, run: Runner = query): Promise<DiaryEntry | null> {
  const { rows } = await run<{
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
  await withTransaction(async (client) => {
    await touchDailyRecord(client, recordDate);
    await client.query(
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
  });
}

export async function getDiet(recordDate: string, run: Runner = query): Promise<DietLog | null> {
  const { rows } = await run<{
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
  await withTransaction(async (client) => {
    await touchDailyRecord(client, recordDate);
    await client.query(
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
  });
}

export async function getFitness(recordDate: string, run: Runner = query): Promise<FitnessLog | null> {
  const [logResult, exerciseResult] = await Promise.all([
    run<{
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
    run<{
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
  await withClient(async (client) => {
    await client.query("BEGIN");

    try {
      await touchDailyRecord(client, recordDate);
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

/** List and version come from one statement, so they always belong to the same snapshot. */
export async function getGlobalTodos(): Promise<{ todos: TodoItem[]; version: number }> {
  const { rows } = await query<{ version: string | null; items: TodoItem[] }>(
    `
      SELECT
        (SELECT version FROM global_todo_state WHERE id = 1) AS version,
        COALESCE(
          (
            SELECT json_agg(
              json_build_object(
                'id', id,
                'title', title,
                'details', details,
                'completed', completed,
                'sortOrder', sort_order
              )
              ORDER BY sort_order ASC, created_at ASC
            )
            FROM global_todo_items
          ),
          '[]'::json
        ) AS items
    `,
  );

  return { todos: rows[0]?.items ?? [], version: Number(rows[0]?.version ?? 0) };
}

export class TodoVersionConflictError extends Error {
  constructor() {
    super("The todo list was changed elsewhere.");
  }
}

/**
 * Replaces the whole list, but only if nobody saved since `baseVersion` was read
 * (optimistic concurrency). Throws TodoVersionConflictError otherwise.
 */
export async function saveGlobalTodos(
  items: Array<Pick<TodoItem, "id" | "title" | "details" | "completed">>,
  baseVersion: number,
) {
  return withTransaction(async (client) => {
    const { rows } = await client.query<{ version: string }>(
      "SELECT version FROM global_todo_state WHERE id = 1 FOR UPDATE",
    );

    if (Number(rows[0]?.version ?? 0) !== baseVersion) {
      throw new TodoVersionConflictError();
    }

    await client.query("DELETE FROM global_todo_items");

    let sortOrder = 0;

    for (const item of items) {
      if (!item.title.trim() && !item.details.trim()) {
        continue;
      }

      await client.query(
        `
          INSERT INTO global_todo_items (id, title, details, completed, sort_order, updated_at)
          VALUES ($1, $2, $3, $4, $5, NOW())
        `,
        [item.id, item.title.trim(), item.details.trim(), item.completed, sortOrder],
      );
      sortOrder += 1;
    }

    const next = await client.query<{ version: string }>(
      "UPDATE global_todo_state SET version = version + 1 WHERE id = 1 RETURNING version",
    );

    return Number(next.rows[0].version);
  });
}

async function countEntryMedia(recordDate: string, run: Runner = query) {
  const { rows } = await run<{ entry_type: EntryType; count: string }>(
    `
      SELECT entry_type, COUNT(*) AS count
      FROM uploaded_files
      WHERE bucket = 'entry' AND record_date = $1
      GROUP BY entry_type
    `,
    [recordDate],
  );
  const counts: Record<EntryType, number> = { diary: 0, diet: 0, fitness: 0 };

  for (const row of rows) {
    counts[row.entry_type] = Number(row.count);
  }

  return counts;
}

/** Entries without content (per ENTRY_KINDS_SQL) are reported as null. */
async function readDailyRecord(run: Runner, recordDate: string): Promise<DailyRecordDetail> {
  // Sequential on purpose: one snapshot client, queries are serialized anyway.
  const diary = await getDiary(recordDate, run);
  const diet = await getDiet(recordDate, run);
  const fitness = await getFitness(recordDate, run);
  const mediaCounts = await countEntryMedia(recordDate, run);
  const contentKinds = await getContentKinds(recordDate, run);

  return {
    date: recordDate,
    diary: contentKinds.has("diary") ? diary : null,
    diet: contentKinds.has("diet") ? diet : null,
    fitness: contentKinds.has("fitness") ? fitness : null,
    mediaCounts,
  };
}

export async function getDailyRecord(recordDate: string) {
  return withSnapshot((run) => readDailyRecord(run, recordDate));
}

/** Days with included content or included photos; excluded types are nulled and their photo counts zeroed. */
export async function exportDailyRecords(
  from: string,
  to: string,
  include: Record<EntryType, boolean>,
): Promise<DailyRecordDetail[]> {
  const kinds = ALL_ENTRY_TYPES.filter((kind) => include[kind]);

  if (kinds.length === 0) {
    return [];
  }

  // One snapshot for the date selection and every day's data.
  return withSnapshot(async (run) => {
    const results: DailyRecordDetail[] = [];

    for (const date of await listEntryDates(from, to, kinds, run)) {
      const record = await readDailyRecord(run, date);
      const filtered: DailyRecordDetail = {
        date,
        diary: include.diary ? record.diary : null,
        diet: include.diet ? record.diet : null,
        fitness: include.fitness ? record.fitness : null,
        mediaCounts: {
          diary: include.diary ? record.mediaCounts.diary : 0,
          diet: include.diet ? record.mediaCounts.diet : 0,
          fitness: include.fitness ? record.mediaCounts.fitness : 0,
        },
      };
      const hasPhotos = Object.values(filtered.mediaCounts).some((count) => count > 0);

      if (filtered.diary || filtered.diet || filtered.fitness || hasPhotos) {
        results.push(filtered);
      }
    }

    return results;
  });
}

/** Latest saved weather snapshot (any place; callers compare date, coordinates and age). */
export async function getWeatherSnapshot(): Promise<WeatherSnapshot | null> {
  const { rows } = await query<{
    city: string;
    weather_date: string | Date;
    summary: string;
    temperature_low: string | null;
    temperature_high: string | null;
    current_temperature: string | null;
    current_summary: string | null;
    latitude: string | null;
    longitude: string | null;
    source: string;
    updated_at: string | Date;
  }>(
    `
      SELECT city, weather_date, summary, temperature_low, temperature_high,
             current_temperature, current_summary, latitude, longitude, source, updated_at
      FROM weather_snapshots
      ORDER BY weather_date DESC
      LIMIT 1
    `,
  );
  const row = rows[0];

  if (!row) {
    return null;
  }

  const num = (value: string | null) => (value === null ? null : Number(value));

  return {
    city: row.city,
    weatherDate: ensureDateShape(row.weather_date),
    summary: row.summary,
    temperatureLow: num(row.temperature_low),
    temperatureHigh: num(row.temperature_high),
    currentTemperature: num(row.current_temperature),
    currentSummary: row.current_summary,
    latitude: num(row.latitude),
    longitude: num(row.longitude),
    source: row.source,
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

export async function saveWeatherSnapshot(input: WeatherSnapshot) {
  await query(
    `
      INSERT INTO weather_snapshots (
        weather_date, city, summary, temperature_low, temperature_high,
        current_temperature, current_summary, latitude, longitude, source, updated_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW())
      ON CONFLICT (weather_date)
      DO UPDATE SET
        city = EXCLUDED.city,
        summary = EXCLUDED.summary,
        temperature_low = EXCLUDED.temperature_low,
        temperature_high = EXCLUDED.temperature_high,
        current_temperature = EXCLUDED.current_temperature,
        current_summary = EXCLUDED.current_summary,
        latitude = EXCLUDED.latitude,
        longitude = EXCLUDED.longitude,
        source = EXCLUDED.source,
        updated_at = NOW()
    `,
    [
      input.weatherDate,
      input.city,
      input.summary,
      input.temperatureLow,
      input.temperatureHigh,
      input.currentTemperature,
      input.currentSummary,
      input.latitude,
      input.longitude,
      input.source,
    ],
  );
}

/** The chosen weather place, or null when none was chosen yet. */
export async function getSavedWeatherLocation() {
  const { rows } = await query<{ name: string; latitude: string; longitude: string }>(
    "SELECT name, latitude, longitude FROM weather_location WHERE id = 1",
  );
  const row = rows[0];
  return row ? { name: row.name, latitude: Number(row.latitude), longitude: Number(row.longitude) } : null;
}

export async function saveWeatherLocation(input: { name: string; latitude: number; longitude: number }) {
  await query(
    `
      INSERT INTO weather_location (id, name, latitude, longitude, updated_at)
      VALUES (1, $1, $2, $3, NOW())
      ON CONFLICT (id) DO UPDATE
      SET name = EXCLUDED.name, latitude = EXCLUDED.latitude, longitude = EXCLUDED.longitude, updated_at = NOW()
    `,
    [input.name, input.latitude, input.longitude],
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

import location from "@/lib/app-location.json";
import { getMessages, type Language } from "@/lib/i18n";
import type { CalendarDay, CyclePhase, CycleSettings, PeriodLog } from "@/lib/types";

/**
 * All server-side "what day is it" decisions use this timezone, independent of
 * the host's TZ. Dates are handled as "yyyy-MM-dd" keys and compared/subtracted
 * as whole calendar days, so DST transitions never shift a day.
 */
export const APP_TIMEZONE = location.timezone;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function splitKey(key: string) {
  const [year, month, day] = key.split("-").map(Number);
  return { year, month, day };
}

function keyFromUtc(date: Date) {
  return date.toISOString().slice(0, 10);
}

/** Calendar-day ordinal of a date key (UTC-based, so DST-free). */
function dayNumber(key: string) {
  const { year, month, day } = splitKey(key);
  return Date.UTC(year, month - 1, day) / MS_PER_DAY;
}

export function addDaysToKey(key: string, days: number) {
  const { year, month, day } = splitKey(key);
  return keyFromUtc(new Date(Date.UTC(year, month - 1, day + days)));
}

export function diffInCalendarDays(laterKey: string, earlierKey: string) {
  return dayNumber(laterKey) - dayNumber(earlierKey);
}

export function todayKey(timeZone = APP_TIMEZONE, now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function currentMonthKey(timeZone = APP_TIMEZONE) {
  return todayKey(timeZone).slice(0, 7);
}

// Supported range. Month keys are one year narrower than date keys so that the
// leading/trailing days of any month grid are themselves valid date keys.
const MIN_YEAR = 1900;
const MAX_YEAR = 2299;

export function isValidDateKey(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const { year, month, day } = splitKey(value);
  return (
    year >= MIN_YEAR && year <= MAX_YEAR && keyFromUtc(new Date(Date.UTC(year, month - 1, day))) === value
  );
}

export function isValidMonthKey(value: string) {
  if (!/^\d{4}-\d{2}$/.test(value)) {
    return false;
  }

  const year = Number(value.slice(0, 4));
  return year > MIN_YEAR && year < MAX_YEAR && isValidDateKey(`${value}-01`);
}

export function shiftMonthKey(monthKey: string, delta: number) {
  const { year, month } = splitKey(`${monthKey}-01`);
  return keyFromUtc(new Date(Date.UTC(year, month - 1 + delta, 1))).slice(0, 7);
}

/** First and last date keys of the 6-row-or-fewer Sunday-start grid for a month. */
export function getCalendarGridRange(monthKey: string) {
  const { year, month } = splitKey(`${monthKey}-01`);
  const first = new Date(Date.UTC(year, month - 1, 1));
  const last = new Date(Date.UTC(year, month, 0));

  return {
    start: addDaysToKey(keyFromUtc(first), -first.getUTCDay()),
    end: addDaysToKey(keyFromUtc(last), 6 - last.getUTCDay()),
  };
}

/** The most recent recorded period start wins over the manual setting. */
export function getCycleAnchorDate(cycleSettings: CycleSettings, periodLogs: PeriodLog[] = []) {
  return periodLogs[0]?.startDate ?? cycleSettings.lastPeriodStart;
}

/** Recorded period days, clipped to [rangeStart, rangeEnd] before iterating. */
export function getRecordedPeriodDates(periodLogs: PeriodLog[], rangeStart: string, rangeEnd: string) {
  const values: string[] = [];

  for (const log of periodLogs) {
    let cursor = log.startDate > rangeStart ? log.startDate : rangeStart;
    const end = log.endDate < rangeEnd ? log.endDate : rangeEnd;

    while (cursor <= end) {
      values.push(cursor);
      cursor = addDaysToKey(cursor, 1);
    }
  }

  return values;
}

export function getCycleStatus(
  cycleSettings: CycleSettings,
  dateKey: string = todayKey(),
): {
  phase: CyclePhase;
  dayInCycle: number;
} {
  const diff = diffInCalendarDays(dateKey, cycleSettings.lastPeriodStart);
  const dayInCycle =
    ((diff % cycleSettings.cycleLength) + cycleSettings.cycleLength) % cycleSettings.cycleLength;

  if (dayInCycle < cycleSettings.periodLength) {
    return { phase: "menstrual", dayInCycle: dayInCycle + 1 };
  }

  const ovulationAnchor = Math.max(cycleSettings.periodLength + 3, cycleSettings.cycleLength - 14);

  if (Math.abs(dayInCycle - ovulationAnchor) <= 1) {
    return { phase: "ovulationWindow", dayInCycle: dayInCycle + 1 };
  }

  if (dayInCycle < ovulationAnchor) {
    return { phase: "follicular", dayInCycle: dayInCycle + 1 };
  }

  return { phase: "luteal", dayInCycle: dayInCycle + 1 };
}

/**
 * @param cycleSettings must already be the effective settings (anchor applied).
 */
export function buildCalendarDays(
  monthKey: string,
  markedDates: string[],
  cycleSettings: CycleSettings,
  periodLogs: PeriodLog[] = [],
  today: string = todayKey(),
) {
  const { start, end } = getCalendarGridRange(monthKey);
  const markedSet = new Set(markedDates);
  const recordedPeriodDates = new Set(getRecordedPeriodDates(periodLogs, start, end));
  const days: CalendarDay[] = [];

  for (let cursor = start; cursor <= end; cursor = addDaysToKey(cursor, 1)) {
    const isRecordedPeriod = recordedPeriodDates.has(cursor);

    days.push({
      date: cursor,
      label: String(splitKey(cursor).day),
      isCurrentMonth: cursor.startsWith(monthKey),
      isToday: cursor === today,
      hasEntry: markedSet.has(cursor),
      cyclePhase: isRecordedPeriod ? "menstrual" : getCycleStatus(cycleSettings, cursor).phase,
      isRecordedPeriod,
    });
  }

  return days;
}

export function getCycleStatusLabel(
  cycleSettings: CycleSettings,
  lang: Language = "en",
  dateKey: string = todayKey(),
) {
  const status = getCycleStatus(cycleSettings, dateKey);
  const messages = getMessages(lang);
  const phaseLabel = messages.cycle.phases[status.phase];

  if (lang === "zh") {
    return `${phaseLabel}（第 ${status.dayInCycle} 天）`;
  }

  return `${phaseLabel} (Day ${status.dayInCycle})`;
}

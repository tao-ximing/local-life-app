import {
  addDays,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  parse,
  parseISO,
  startOfMonth,
  startOfWeek,
} from "date-fns";

import { getMessages, type Language } from "@/lib/i18n";
import type { CalendarDay, CyclePhase, CycleSettings, PeriodLog } from "@/lib/types";

export function isValidDateKey(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const parsed = parseISO(value);
  return !Number.isNaN(parsed.getTime()) && format(parsed, "yyyy-MM-dd") === value;
}

export function isValidMonthKey(value: string) {
  if (!/^\d{4}-\d{2}$/.test(value)) {
    return false;
  }

  const parsed = parse(value, "yyyy-MM", new Date());
  return !Number.isNaN(parsed.getTime()) && format(parsed, "yyyy-MM") === value;
}

export function getCycleAnchorDate(cycleSettings: CycleSettings, periodLogs: PeriodLog[] = []) {
  return periodLogs[0]?.startDate ?? cycleSettings.lastPeriodStart;
}

export function getRecordedPeriodDates(
  periodLogs: PeriodLog[],
  rangeStart?: Date,
  rangeEnd?: Date,
) {
  const values: string[] = [];

  for (const log of periodLogs) {
    let cursor = parseISO(log.startDate);
    const end = parseISO(log.endDate);

    while (cursor <= end) {
      if ((!rangeStart || cursor >= rangeStart) && (!rangeEnd || cursor <= rangeEnd)) {
        values.push(format(cursor, "yyyy-MM-dd"));
      }

      cursor = addDays(cursor, 1);
    }
  }

  return values;
}

export function getCycleStatus(
  cycleSettings: CycleSettings,
  date = new Date(),
): {
  phase: CyclePhase;
  dayInCycle: number;
} {
  const start = parseISO(cycleSettings.lastPeriodStart);
  const diff = Math.floor((date.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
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

export function buildCalendarDays(
  monthKey: string,
  markedDates: string[],
  cycleSettings: CycleSettings,
  periodLogs: PeriodLog[] = [],
) {
  const monthDate = parse(`${monthKey}-01`, "yyyy-MM-dd", new Date());
  const gridStart = startOfWeek(startOfMonth(monthDate), { weekStartsOn: 0 });
  const gridEnd = endOfWeek(endOfMonth(monthDate), { weekStartsOn: 0 });
  const markedSet = new Set(markedDates);
  const effectiveSettings = {
    ...cycleSettings,
    lastPeriodStart: getCycleAnchorDate(cycleSettings, periodLogs),
  };
  const recordedPeriodDates = new Set(getRecordedPeriodDates(periodLogs, gridStart, gridEnd));
  const days: CalendarDay[] = [];
  let cursor = gridStart;

  while (cursor <= gridEnd) {
    const key = format(cursor, "yyyy-MM-dd");
    const isRecordedPeriod = recordedPeriodDates.has(key);
    const cycleStatus = getCycleStatus(effectiveSettings, cursor);

    days.push({
      date: key,
      label: format(cursor, "d"),
      isCurrentMonth: isSameMonth(cursor, monthDate),
      isToday: isSameDay(cursor, new Date()),
      hasEntry: markedSet.has(key),
      cyclePhase: isRecordedPeriod ? "menstrual" : cycleStatus.phase,
      isRecordedPeriod,
    });

    cursor = addDays(cursor, 1);
  }

  return days;
}

export function getCycleStatusLabel(
  cycleSettings: CycleSettings,
  lang: Language = "en",
  date = new Date(),
) {
  const status = getCycleStatus(cycleSettings, date);
  const messages = getMessages(lang);
  const phaseLabel = messages.cycle.phases[status.phase];

  if (lang === "zh") {
    return `${phaseLabel}（第 ${status.dayInCycle} 天）`;
  }

  return `${phaseLabel} (Day ${status.dayInCycle})`;
}

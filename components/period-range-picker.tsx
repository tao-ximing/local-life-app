"use client";

import {
  addDays,
  addMonths,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";

import { useLanguage } from "@/components/providers/language-provider";
import { IconButton, buttonStyles } from "@/components/ui";
import { formatMonthLabel, formatShortDate } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { todayKey } from "@/lib/date";

export function PeriodRangePicker({
  value,
  onChange,
}: {
  value: { startDate: string; endDate: string };
  onChange: (nextValue: { startDate: string; endDate: string }) => void;
}) {
  const { lang, messages } = useLanguage();
  const [currentMonth, setCurrentMonth] = useState(() => startOfMonth(parseISO(value.startDate)));
  const [selectingEdge, setSelectingEdge] = useState<"start" | "end">("start");
  const monthStart = startOfMonth(currentMonth);
  const gridStart = startOfWeek(monthStart, { weekStartsOn: 0 });
  const gridEnd = endOfWeek(endOfMonth(currentMonth), { weekStartsOn: 0 });
  const startDate = parseISO(value.startDate);
  const endDate = parseISO(value.endDate);
  const days: Date[] = [];

  let cursor = gridStart;
  while (cursor <= gridEnd) {
    days.push(cursor);
    cursor = addDays(cursor, 1);
  }

  function handleSelect(date: Date) {
    const key = format(date, "yyyy-MM-dd");

    if (selectingEdge === "start") {
      onChange({ startDate: key, endDate: key });
      setSelectingEdge("end");
      return;
    }

    if (key < value.startDate) {
      onChange({ startDate: key, endDate: value.startDate });
    } else {
      onChange({ startDate: value.startDate, endDate: key });
    }

    setSelectingEdge("start");
  }

  function resetSelection() {
    const today = todayKey();
    onChange({ startDate: today, endDate: today });
    setCurrentMonth(startOfMonth(parseISO(today)));
    setSelectingEdge("start");
  }

  return (
    <div className="rounded-3xl border border-line bg-surface p-4">
      <div className="flex items-center justify-between">
        <IconButton label={messages.calendar.prevMonth} onClick={() => setCurrentMonth((current) => addMonths(current, -1))} className="-ml-2">
          <ChevronLeft className="h-5 w-5" />
        </IconButton>
        <p className="text-[15px] font-semibold">{formatMonthLabel(currentMonth, lang)}</p>
        <IconButton label={messages.calendar.nextMonth} onClick={() => setCurrentMonth((current) => addMonths(current, 1))} className="-mr-2">
          <ChevronRight className="h-5 w-5" />
        </IconButton>
      </div>

      <div className="mt-2 grid grid-cols-7 text-center text-[11px] font-medium text-ink-3">
        {messages.calendar.weekLabels.map((label) => (
          <div key={label} className="py-1">
            {label}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-y-1">
        {days.map((day, index) => {
          const isCurrent = isSameMonth(day, currentMonth);
          const isStart = isSameDay(day, startDate);
          const isEnd = isSameDay(day, endDate);
          const isInRange = day >= startDate && day <= endDate;
          const isToday = format(day, "yyyy-MM-dd") === todayKey();
          const column = index % 7;

          return (
            <button
              key={format(day, "yyyy-MM-dd")}
              type="button"
              onClick={() => handleSelect(day)}
              className={cn(
                "relative flex h-10 items-center justify-center text-sm tabular-nums",
                !isCurrent && "text-ink-3",
              )}
            >
              {isInRange ? (
                <span
                  aria-hidden
                  className={cn(
                    "absolute inset-y-1 inset-x-0 bg-period-soft",
                    (isStart || column === 0) && "left-1 rounded-l-full",
                    (isEnd || column === 6) && "right-1 rounded-r-full",
                  )}
                />
              ) : null}
              <span
                className={cn(
                  "relative flex h-8 w-8 items-center justify-center rounded-full",
                  (isStart || isEnd) && "bg-period font-semibold text-on-period",
                  isToday && !isStart && !isEnd && "ring-1 ring-ink-3",
                )}
              >
                {format(day, "d")}
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 border-t border-line pt-3">
        <p className="min-w-0 text-sm">
          <span className="text-ink-2">{selectingEdge === "end" ? messages.cycleSettings.pickEnd : messages.cycleSettings.selectedRange}{lang === "zh" ? "：" : ": "}</span>
          <span className="whitespace-nowrap tabular-nums">{formatShortDate(startDate, lang)}</span>
          {" – "}
          <span className="whitespace-nowrap tabular-nums">{formatShortDate(endDate, lang)}</span>
        </p>
        <button type="button" onClick={resetSelection} className={cn(buttonStyles.ghost, "-mr-2")}>
          {messages.cycleSettings.resetSelection}
        </button>
      </div>
    </div>
  );
}

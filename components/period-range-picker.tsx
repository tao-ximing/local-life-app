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
  const [currentMonth, setCurrentMonth] = useState(() => startOfMonth(parseISO(todayKey())));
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
    <div className="rounded-[24px] bg-white/72 p-4 ring-1 ring-[var(--app-line)]">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-[var(--app-text)]">
            {messages.cycleSettings.rangePickerTitle}
          </p>
          <p className="mt-1 text-xs leading-5 text-[var(--app-muted)]">
            {messages.cycleSettings.rangePickerHint}
          </p>
        </div>
        <button
          type="button"
          onClick={resetSelection}
          className="rounded-full border border-[var(--app-line)] bg-white px-3 py-1.5 text-xs font-medium text-[var(--app-text)] transition hover:bg-[var(--app-primary)]/8"
        >
          {messages.cycleSettings.resetSelection}
        </button>
      </div>

      <div className="mt-4 flex items-center justify-between">
        <button
          type="button"
          onClick={() => setCurrentMonth((current) => addMonths(current, -1))}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-[var(--app-text)] ring-1 ring-[var(--app-line)] transition hover:bg-[var(--app-primary)]/10"
          aria-label={messages.calendar.prevMonth}
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <p className="text-sm font-semibold text-[var(--app-text)]">
          {formatMonthLabel(currentMonth, lang)}
        </p>
        <button
          type="button"
          onClick={() => setCurrentMonth((current) => addMonths(current, 1))}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-[var(--app-text)] ring-1 ring-[var(--app-line)] transition hover:bg-[var(--app-primary)]/10"
          aria-label={messages.calendar.nextMonth}
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-4 grid grid-cols-7 gap-2 text-center text-[11px] font-medium text-[var(--app-muted)]">
        {messages.calendar.weekLabels.map((label) => (
          <div key={label} className="py-1">
            {label}
          </div>
        ))}
      </div>

      <div className="mt-2 grid grid-cols-7 gap-2">
        {days.map((day) => {
          const isCurrent = isSameMonth(day, currentMonth);
          const isStart = isSameDay(day, startDate);
          const isEnd = isSameDay(day, endDate);
          const isInRange = day >= startDate && day <= endDate;
          const isToday = format(day, "yyyy-MM-dd") === todayKey();

          return (
            <button
              key={format(day, "yyyy-MM-dd")}
              type="button"
              onClick={() => handleSelect(day)}
              className={cn(
                "relative flex aspect-square items-center justify-center rounded-2xl text-sm transition",
                isCurrent ? "text-[var(--app-text)]" : "text-[var(--app-muted)]/40",
                isInRange && "bg-[var(--app-period)]/45",
                (isStart || isEnd) && "bg-[var(--app-primary)] text-white",
                isToday && "ring-2 ring-[var(--app-primary)]/35",
                !isStart && !isEnd && "hover:bg-[var(--app-primary)]/10",
              )}
            >
              <span>{format(day, "d")}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-4 rounded-[20px] bg-[var(--app-primary)]/8 px-4 py-3 text-sm text-[var(--app-text)]">
        <span className="font-medium">{messages.cycleSettings.selectedRange}:</span>{" "}
        {formatShortDate(startDate, lang)} - {formatShortDate(endDate, lang)}
      </div>
    </div>
  );
}

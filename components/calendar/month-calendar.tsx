import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

import type { CalendarDay } from "@/lib/types";
import { cn } from "@/lib/utils";

function getPhaseClassName(day: CalendarDay) {
  switch (day.cyclePhase) {
    case "menstrual":
      return "bg-[var(--app-period)]/75";
    case "follicular":
      return "bg-[var(--app-follicular)]";
    case "ovulationWindow":
      return "bg-[var(--app-ovulation)]";
    case "luteal":
      return "bg-[var(--app-luteal)]";
    default:
      return "";
  }
}

function getRecordedPeriodAccent(day: CalendarDay) {
  if (!day.isRecordedPeriod) {
    return "";
  }

  return "ring-2 ring-rose-300/95 ring-offset-1 ring-offset-white";
}

export function MonthCalendar({
  monthLabel,
  monthKey,
  prevMonthKey,
  nextMonthKey,
  days,
  sectionLabel,
  weekLabels,
  prevMonthLabel,
  nextMonthLabel,
  legendTitle,
  legendItems,
}: {
  monthLabel: string;
  monthKey: string;
  /** null at the edge of the supported date range: the arrow is shown disabled. */
  prevMonthKey: string | null;
  nextMonthKey: string | null;
  days: CalendarDay[];
  sectionLabel: string;
  weekLabels: readonly string[];
  prevMonthLabel: string;
  nextMonthLabel: string;
  legendTitle: string;
  legendItems: Array<{ key: string; label: string; swatchClassName: string }>;
}) {
  return (
    <section className="app-card rounded-[30px] p-5">
      <div className="mb-5 flex items-center justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.22em] text-[var(--app-muted)]">
            {sectionLabel}
          </p>
          <h2 className="page-title mt-1 text-4xl font-semibold text-[var(--app-text)]">
            {monthLabel}
          </h2>
        </div>
        <div className="flex items-center gap-2">
          {prevMonthKey ? (
            <Link
              href={{ pathname: "/calendar", query: { month: prevMonthKey } }}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-[var(--app-text)] ring-1 ring-[var(--app-line)] transition hover:bg-[var(--app-primary)]/10"
              aria-label={prevMonthLabel}
            >
              <ChevronLeft className="h-5 w-5" />
            </Link>
          ) : (
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-[var(--app-text)] ring-1 ring-[var(--app-line)] transition hover:bg-[var(--app-primary)]/10 opacity-40" aria-disabled="true" aria-label={prevMonthLabel}>
              <ChevronLeft className="h-5 w-5" />
            </span>
          )}
          {nextMonthKey ? (
            <Link
              href={{ pathname: "/calendar", query: { month: nextMonthKey } }}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-[var(--app-text)] ring-1 ring-[var(--app-line)] transition hover:bg-[var(--app-primary)]/10"
              aria-label={nextMonthLabel}
            >
              <ChevronRight className="h-5 w-5" />
            </Link>
          ) : (
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-[var(--app-text)] ring-1 ring-[var(--app-line)] transition hover:bg-[var(--app-primary)]/10 opacity-40" aria-disabled="true" aria-label={nextMonthLabel}>
              <ChevronRight className="h-5 w-5" />
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-7 gap-2 text-center text-xs font-medium text-[var(--app-muted)]">
        {weekLabels.map((label) => (
          <div key={label} className="py-2">
            {label}
          </div>
        ))}
      </div>

      <div className="mt-2 grid grid-cols-7 gap-2">
        {days.map((day) => (
          <Link
            key={`${monthKey}-${day.date}`}
            href={`/daily-record/${day.date}`}
            className={cn(
              "relative flex aspect-square items-center justify-center rounded-2xl text-sm transition",
              day.isCurrentMonth ? "text-[var(--app-text)]" : "text-[var(--app-muted)]/55",
              getPhaseClassName(day),
              getRecordedPeriodAccent(day),
              day.isToday && "ring-2 ring-[var(--app-primary)]/70",
              !day.isToday && "hover:brightness-[0.98]",
            )}
          >
            <span>{day.label}</span>
            {day.hasEntry ? (
              <span className="absolute bottom-2 h-1.5 w-1.5 rounded-full bg-[var(--app-primary-deep)]" />
            ) : null}
          </Link>
        ))}
      </div>

      <div className="mt-5 rounded-[24px] bg-[rgba(255,255,255,0.72)] px-4 py-3 ring-1 ring-[var(--app-line)]">
        <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[var(--app-muted)]">
          {legendTitle}
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {legendItems.map((item) => (
            <div key={item.key} className="flex items-center gap-2 rounded-full bg-white/70 px-3 py-2">
              <span className={cn("h-3 w-3 rounded-full ring-1 ring-black/5", item.swatchClassName)} />
              <span className="text-xs text-[var(--app-text)]">{item.label}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

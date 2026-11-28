import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

import type { CalendarDay, CyclePhase } from "@/lib/types";
import { cn } from "@/lib/utils";

export const PHASE_SOFT: Record<CyclePhase, string> = {
  menstrual: "bg-period-soft",
  follicular: "bg-follicular-soft",
  ovulationWindow: "bg-ovulation-soft",
  luteal: "bg-luteal-soft",
};

export const PHASE_SOLID: Record<CyclePhase, string> = {
  menstrual: "bg-period",
  follicular: "bg-follicular",
  ovulationWindow: "bg-ovulation",
  luteal: "bg-luteal",
};

/** Same key on neighbouring days joins their ribbons into one band. */
function ribbonKey(day: CalendarDay | undefined) {
  if (!day) {
    return "";
  }

  return day.isRecordedPeriod ? "recorded" : day.cyclePhase;
}

function MonthArrow({
  monthKey,
  from,
  label,
  children,
}: {
  monthKey: string | null;
  from?: string;
  label: string;
  children: React.ReactNode;
}) {
  const className = "flex h-10 w-10 items-center justify-center rounded-full text-ink transition hover:bg-surface-2";

  if (!monthKey) {
    return (
      <span className={cn(className, "opacity-30")} aria-disabled="true" aria-label={label}>
        {children}
      </span>
    );
  }

  return (
    <Link href={{ pathname: "/calendar", query: from ? { month: monthKey, from } : { month: monthKey } }} className={className} aria-label={label}>
      {children}
    </Link>
  );
}

export function MonthCalendar({
  monthKey,
  monthName,
  year,
  prevMonthKey,
  nextMonthKey,
  days,
  weekLabels,
  prevMonthLabel,
  nextMonthLabel,
  legendItems,
  todayHref,
  todayLabel,
  from,
}: {
  monthKey: string;
  monthName: string;
  year: string;
  /** null at the edge of the supported date range: the arrow is shown disabled. */
  prevMonthKey: string | null;
  nextMonthKey: string | null;
  days: CalendarDay[];
  weekLabels: readonly string[];
  prevMonthLabel: string;
  nextMonthLabel: string;
  legendItems: Array<{ key: string; label: string; swatchClassName: string }>;
  /** Link back to the current month; shown only when viewing another month. */
  todayHref: string | null;
  todayLabel: string;
  /** Day the month view was opened from; kept while changing months so "back" returns there. */
  from?: string;
}) {
  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-y-2 pb-4 pt-6">
        <div className="flex min-w-0 items-baseline gap-3">
          <h1 className="font-serif text-[34px] font-bold leading-none tracking-tight">{monthName}</h1>
          <span className="font-numeral text-2xl leading-none text-ink-3">{year}</span>
        </div>
        <div className="-mr-2 ml-auto flex items-center">
          {todayHref ? (
            <Link href={todayHref} className="mr-1 flex h-10 items-center rounded-full bg-surface-2 px-4 text-xs font-medium">
              {todayLabel}
            </Link>
          ) : null}
          <MonthArrow monthKey={prevMonthKey} from={from} label={prevMonthLabel}>
            <ChevronLeft className="h-5 w-5" />
          </MonthArrow>
          <MonthArrow monthKey={nextMonthKey} from={from} label={nextMonthLabel}>
            <ChevronRight className="h-5 w-5" />
          </MonthArrow>
        </div>
      </div>

      <div className="grid grid-cols-7 pb-1 text-center text-[11px] font-medium text-ink-3">
        {weekLabels.map((label) => (
          <div key={label}>{label}</div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-y-1">
        {days.map((day, index) => {
          const key = ribbonKey(day);
          const column = index % 7;
          const joinsLeft = column > 0 && ribbonKey(days[index - 1]) === key;
          const joinsRight = column < 6 && ribbonKey(days[index + 1]) === key;

          return (
            <Link
              key={`${monthKey}-${day.date}`}
              href={`/day/${day.date}`}
              aria-label={day.date}
              className={cn(
                "group relative flex h-[58px] flex-col items-center pt-1.5 transition",
              )}
            >
              <span
                className={cn(
                  "flex h-8 w-8 items-center justify-center rounded-full text-[15px] tabular-nums transition group-hover:bg-surface-2",
                  !day.isCurrentMonth && "text-ink-3",
                  day.isToday && "bg-ink font-semibold text-paper group-hover:bg-ink",
                )}
              >
                {day.label}
              </span>
              <span
                className={cn("mt-1 h-1 w-1 rounded-full", day.hasEntry ? "bg-accent" : "bg-transparent")}
                aria-hidden
              />
              <span
                aria-hidden
                className={cn(
                  "absolute inset-x-0 bottom-1 h-[5px]",
                  day.isRecordedPeriod ? "bg-period" : PHASE_SOFT[day.cyclePhase],
                  !day.isCurrentMonth && "opacity-40",
                  !joinsLeft && "ml-1 rounded-l-full",
                  !joinsRight && "mr-1 rounded-r-full",
                )}
              />
            </Link>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 px-1">
        {legendItems.map((item) => (
          <div key={item.key} className="flex items-center gap-1.5 text-[11px] text-ink-2">
            <span className={cn("h-[5px] w-3.5 rounded-full", item.swatchClassName)} />
            {item.label}
          </div>
        ))}
      </div>
    </section>
  );
}

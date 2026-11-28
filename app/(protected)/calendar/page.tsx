import { parseISO } from "date-fns";
import { redirect } from "next/navigation";

import { MonthCalendar, PHASE_SOFT } from "@/components/calendar/month-calendar";
import { TopBar } from "@/components/ui";
import { currentMonthKey, isValidDateKey, isValidMonthKey, shiftMonthKey } from "@/lib/date";
import { formatMonthName, getMessages } from "@/lib/i18n";
import { getLanguage } from "@/lib/server/i18n";
import { getCalendarSnapshot } from "@/lib/server/queries";

/** Month overview opened from the day view's month title; tapping a date returns to that day. */
export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const requestedMonth = typeof params.month === "string" ? params.month : "";
  const from = typeof params.from === "string" && isValidDateKey(params.from) ? params.from : null;

  // Bare /calendar was the home page before v0.4, and home-screen icons added
  // back then still launch it: send those to the Today view.
  if (!requestedMonth && !from) {
    redirect("/today");
  }

  const thisMonth = currentMonthKey();
  const monthKey = isValidMonthKey(requestedMonth) ? requestedMonth : thisMonth;
  const lang = await getLanguage();
  const messages = getMessages(lang);
  const snapshot = await getCalendarSnapshot(monthKey, lang);
  const prevMonthKey = shiftMonthKey(monthKey, -1);
  const nextMonthKey = shiftMonthKey(monthKey, 1);
  const monthDate = parseISO(`${monthKey}-01`);
  const legendItems = [
    { key: "recordedPeriod", label: messages.cycle.recordedPeriod, swatchClassName: "bg-period" },
    { key: "menstrual", label: messages.cycle.predictedPeriod, swatchClassName: PHASE_SOFT.menstrual },
    { key: "follicular", label: messages.cycle.phases.follicular, swatchClassName: PHASE_SOFT.follicular },
    { key: "ovulationWindow", label: messages.cycle.phases.ovulationWindow, swatchClassName: PHASE_SOFT.ovulationWindow },
    { key: "luteal", label: messages.cycle.phases.luteal, swatchClassName: PHASE_SOFT.luteal },
  ];

  return (
    <>
      <TopBar backHref={from ? `/day/${from}` : "/today"} backLabel={messages.meta.back} />
      <MonthCalendar
        monthKey={monthKey}
        monthName={formatMonthName(monthDate, lang)}
        year={String(monthDate.getFullYear())}
        prevMonthKey={isValidMonthKey(prevMonthKey) ? prevMonthKey : null}
        nextMonthKey={isValidMonthKey(nextMonthKey) ? nextMonthKey : null}
        days={snapshot.days}
        weekLabels={messages.calendar.weekLabels}
        prevMonthLabel={messages.calendar.prevMonth}
        nextMonthLabel={messages.calendar.nextMonth}
        legendItems={legendItems}
        todayHref={monthKey === thisMonth ? null : from ? `/calendar?month=${thisMonth}&from=${from}` : `/calendar?month=${thisMonth}`}
        todayLabel={messages.calendar.thisMonth}
        from={from ?? undefined}
      />
    </>
  );
}

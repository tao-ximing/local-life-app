import Link from "next/link";
import { CheckSquare, CloudSun, Flower2 } from "lucide-react";

import { CalendarExport } from "@/components/calendar-export";
import { MonthCalendar } from "@/components/calendar/month-calendar";
import { LanguageToggle } from "@/components/language-toggle";
import { PageHeader } from "@/components/page-header";
import { currentMonthKey, isValidMonthKey, shiftMonthKey, todayKey } from "@/lib/date";
import { getMessages } from "@/lib/i18n";
import { getLanguage } from "@/lib/server/i18n";
import { getCalendarSnapshot, getGlobalTodos } from "@/lib/server/queries";
import { getWeatherForCalendar } from "@/lib/server/weather";
import { buildTodoSummary, summarizeText } from "@/lib/utils";

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const resolvedSearchParams = await searchParams;
  const requestedMonth =
    typeof resolvedSearchParams.month === "string" ? resolvedSearchParams.month : "";
  const monthKey = isValidMonthKey(requestedMonth) ? requestedMonth : currentMonthKey();
  const lang = await getLanguage();
  const messages = getMessages(lang);
  const [snapshot, todoState, weather] = await Promise.all([
    getCalendarSnapshot(monthKey, lang),
    getGlobalTodos(),
    getWeatherForCalendar(),
  ]);
  const todos = todoState.todos;
  const weatherIsToday = weather?.weatherDate === todayKey();
  const completedTodos = todos.filter((item) => item.completed).length;
  const legendItems = [
    {
      key: "recordedPeriod",
      label: messages.cycle.recordedPeriod,
      swatchClassName: "bg-[var(--app-period)] ring-2 ring-rose-300",
    },
    {
      key: "menstrual",
      label: messages.cycle.phases.menstrual,
      swatchClassName: "bg-[var(--app-period)]",
    },
    {
      key: "follicular",
      label: messages.cycle.phases.follicular,
      swatchClassName: "bg-[var(--app-follicular)]",
    },
    {
      key: "ovulationWindow",
      label: messages.cycle.phases.ovulationWindow,
      swatchClassName: "bg-[var(--app-ovulation)]",
    },
    {
      key: "luteal",
      label: messages.cycle.phases.luteal,
      swatchClassName: "bg-[var(--app-luteal)]",
    },
  ];

  return (
    <>
      <PageHeader
        title={messages.calendar.title}
        description={messages.calendar.description}
        action={<div className="flex items-start gap-2"><LanguageToggle /><CalendarExport /></div>}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="app-card rounded-[28px] p-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-[var(--app-muted)]">
                {messages.calendar.cycleStatusLabel}
              </p>
              <p className="mt-2 text-lg font-semibold text-[var(--app-text)]">{snapshot.cycleStatus}</p>
              <p className="mt-2 text-sm leading-6 text-[var(--app-muted)]">
                {messages.calendar.cycleHint}
              </p>
            </div>
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--app-primary)]/14 text-[var(--app-primary-deep)]">
              <Flower2 className="h-6 w-6" />
            </div>
          </div>

          <Link
            href="/mine/cycle-settings?from=calendar"
            className="mt-5 inline-flex rounded-full bg-[var(--app-primary)] px-4 py-2 text-sm font-medium text-white transition hover:bg-[var(--app-primary-deep)]"
          >
            {messages.calendar.editPeriod}
          </Link>
        </div>

        <div className="app-card rounded-[28px] p-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-[var(--app-muted)]">
                {weather && !weatherIsToday ? messages.calendar.weatherTitleStale : messages.calendar.weatherTitle}
              </p>
              <p className="mt-2 text-lg font-semibold text-[var(--app-text)]">
                {weather
                  ? `${weather.city} · ${weather.summary}`
                  : messages.calendar.weatherFallback}
              </p>
              <p className="mt-2 text-sm leading-6 text-[var(--app-muted)]">
                {weather && weather.temperatureLow !== null && weather.temperatureHigh !== null
                  ? `${Math.round(weather.temperatureLow)}° - ${Math.round(weather.temperatureHigh)}°`
                  : messages.calendar.weatherRefreshNote}
              </p>
              {weather ? (
                <p className="mt-2 text-xs text-[var(--app-muted)]">
                  {weatherIsToday
                    ? messages.common.updatedToday
                    : `${messages.common.weatherAsOf} ${weather.weatherDate}`}{" "}
                  · {weather.source}
                </p>
              ) : null}
            </div>
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-sky-100 text-sky-700">
              <CloudSun className="h-6 w-6" />
            </div>
          </div>
        </div>
      </div>

      <MonthCalendar
        monthLabel={snapshot.monthLabel}
        monthKey={snapshot.monthKey}
        prevMonthKey={isValidMonthKey(shiftMonthKey(monthKey, -1)) ? shiftMonthKey(monthKey, -1) : null}
        nextMonthKey={isValidMonthKey(shiftMonthKey(monthKey, 1)) ? shiftMonthKey(monthKey, 1) : null}
        days={snapshot.days}
        sectionLabel={messages.calendar.sectionLabel}
        weekLabels={messages.calendar.weekLabels}
        prevMonthLabel={messages.calendar.prevMonth}
        nextMonthLabel={messages.calendar.nextMonth}
        legendTitle={messages.calendar.legendTitle}
        legendItems={legendItems}
      />

      <Link href="/todo" className="app-card block rounded-[28px] p-5 transition hover:-translate-y-0.5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-[var(--app-muted)]">
              {messages.calendar.todoTitle}
            </p>
            <p className="mt-2 text-lg font-semibold text-[var(--app-text)]">
              {buildTodoSummary(completedTodos, todos.length, lang)}
            </p>
            <p className="mt-2 text-sm leading-6 text-[var(--app-muted)]">
              {todos.length > 0
                ? summarizeText(todos.map((item) => item.title).filter(Boolean).join(lang === "zh" ? "，" : ", "), 96)
                : messages.calendar.todoEmpty}
            </p>
          </div>
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--app-primary)]/14 text-[var(--app-primary-deep)]">
            <CheckSquare className="h-6 w-6" />
          </div>
        </div>
      </Link>

      <div className="rounded-[22px] px-2 py-1 text-center text-xs leading-6 text-[var(--app-muted)]">
        {messages.calendar.footnote}
      </div>
    </>
  );
}

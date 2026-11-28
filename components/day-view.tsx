import Image from "next/image";
import Link from "next/link";
import { parseISO } from "date-fns";
import {
  BookOpenText,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Plus,
  UtensilsCrossed,
  type LucideIcon,
} from "lucide-react";

import { PHASE_SOFT, PHASE_SOLID } from "@/components/calendar/month-calendar";
import { ExportDayButton } from "@/components/export-panel";
import { PeriodToggle } from "@/components/period-toggle";
import { RefreshOnSave } from "@/components/refresh-on-save";
import { WeatherArt } from "@/components/weather-art";
import { WeekSwipe } from "@/components/week-swipe";
import { addDaysToKey, diffInCalendarDays, getCycleStatus, isValidDateKey, todayKey } from "@/lib/date";
import {
  formatMonthLabel,
  formatWeekday,
  getMessages,
  getMoodLabel,
  joinLocalized,
  type Language,
} from "@/lib/i18n";
import { getCalendarSnapshot, getDailyRecord, listEntryMedia, listPeriodLogs } from "@/lib/server/queries";
import { getWeatherForToday, localizeWeatherSummary, weatherKind } from "@/lib/server/weather";
import type { CalendarDay, EntryMediaItem } from "@/lib/types";
import { cn, formatEstimateRange, summarizeText } from "@/lib/utils";

const dayHref = (date: string) => (date === todayKey() ? "/today" : `/day/${date}`);

function EntryBlock({
  href,
  icon: Icon,
  title,
  meta,
  summary,
  emptyText,
  photos,
  filled,
}: {
  href: string;
  icon: LucideIcon;
  title: string;
  meta?: string;
  summary: string;
  emptyText: string;
  photos: EntryMediaItem[];
  filled: boolean;
}) {
  const shown = photos.slice(0, 4);
  const extra = photos.length - shown.length;

  if (!filled) {
    return (
      <Link
        href={href}
        className="flex items-center gap-3 rounded-3xl border border-dashed border-line px-4 py-4 text-ink-2 transition active:scale-[0.99]"
      >
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-surface-2">
          <Icon className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-medium text-ink">{title}</span>
          <span className="block text-xs leading-5">{emptyText}</span>
        </span>
        <Plus className="h-5 w-5" />
      </Link>
    );
  }

  return (
    <Link href={href} className="block rounded-3xl border border-line bg-surface p-4 transition active:scale-[0.99]">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-surface-2">
          <Icon className="h-5 w-5" />
        </span>
        <span className="flex-1 text-[15px] font-medium">{title}</span>
        {meta ? <span className="max-w-[45%] truncate text-xs text-ink-2">{meta}</span> : null}
        <ChevronRight className="h-4 w-4 text-ink-3" />
      </div>
      {summary ? <p className="mt-3 line-clamp-3 text-[15px] leading-7 text-ink">{summary}</p> : null}
      {shown.length > 0 ? (
        <div className="mt-3 grid grid-cols-4 gap-2">
          {shown.map((photo, index) => (
            <div key={photo.id} className="relative aspect-square overflow-hidden rounded-xl bg-surface-2">
              <Image src={`/api/files/${photo.id}`} alt={photo.originalName} fill unoptimized sizes="25vw" className="object-cover" />
              {index === shown.length - 1 && extra > 0 ? (
                <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-sm font-medium text-white">
                  +{extra}
                </span>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </Link>
  );
}

function WeekStrip({ week, selected, weekLabels }: { week: CalendarDay[]; selected: string; weekLabels: readonly string[] }) {
  return (
    <div className="grid grid-cols-7">
      {week.map((day, index) => {
        const isSelected = day.date === selected;
        const ribbon = (other: CalendarDay | undefined) =>
          other ? (other.isRecordedPeriod ? "recorded" : other.cyclePhase) : "";
        const key = ribbon(day);
        const joinsLeft = index > 0 && ribbon(week[index - 1]) === key;
        const joinsRight = index < 6 && ribbon(week[index + 1]) === key;

        return (
          <Link
            key={day.date}
            href={dayHref(day.date)}
            aria-current={isSelected ? "date" : undefined}
            aria-label={day.date}
            className="relative flex h-[76px] flex-col items-center pt-1"
          >
            <span className="text-[11px] text-ink-2">{weekLabels[index]}</span>
            <span
              className={cn(
                "mt-1 flex h-9 w-9 items-center justify-center rounded-full text-[15px] tabular-nums",
                isSelected ? "bg-ink font-semibold text-paper" : day.isToday && "ring-1 ring-ink",
              )}
            >
              {day.label}
            </span>
            <span className={cn("mt-1 h-1 w-1 rounded-full", day.hasEntry ? "bg-accent" : "bg-transparent")} aria-hidden />
            <span
              aria-hidden
              className={cn(
                "absolute inset-x-0 bottom-0.5 h-[5px]",
                day.isRecordedPeriod ? "bg-period" : PHASE_SOFT[day.cyclePhase],
                !joinsLeft && "ml-1 rounded-l-full",
                !joinsRight && "mr-1 rounded-r-full",
              )}
            />
          </Link>
        );
      })}
    </div>
  );
}

/** The "Today" tab: a week strip, the day's cycle state, and its three entries. */
export async function DayView({ date, lang }: { date: string; lang: Language }) {
  const messages = getMessages(lang);
  const today = todayKey();
  const isToday = date === today;
  const monthKey = date.slice(0, 7);
  const [record, diaryPhotos, dietPhotos, fitnessPhotos, snapshot, periodLogs, weather] = await Promise.all([
    getDailyRecord(date),
    listEntryMedia(date, "diary"),
    listEntryMedia(date, "diet"),
    listEntryMedia(date, "fitness"),
    getCalendarSnapshot(monthKey, lang),
    listPeriodLogs(),
    isToday ? getWeatherForToday() : Promise.resolve(null),
  ]);
  const index = snapshot.days.findIndex((day) => day.date === date);
  const week = snapshot.days.slice(index - (index % 7), index - (index % 7) + 7);
  const currentDate = parseISO(date);
  const prevWeek = addDaysToKey(date, -7);
  const nextWeek = addDaysToKey(date, 7);
  const period = periodLogs.find((log) => log.startDate <= date && date <= log.endDate);
  const cycle = getCycleStatus(snapshot.cycleSettings, date);
  const separator = lang === "zh" ? "，" : ", ";
  const colon = lang === "zh" ? "：" : ": ";

  const diarySummary = record.diary
    ? [record.diary.title, summarizeText(record.diary.content, 140)].filter(Boolean).join(" — ")
    : "";
  const diet = record.diet;
  const dietSummary = diet
    ? summarizeText(
        (
          [
            [messages.diet.breakfast, diet.breakfast],
            [messages.diet.lunch, diet.lunch],
            [messages.diet.dinner, diet.dinner],
            [messages.diet.snacksShort, diet.snacks],
          ] as const
        )
          .filter(([, text]) => text.trim())
          .map(([label, text]) => `${label}${colon}${text.trim()}`)
          .join(separator) || diet.notes,
        140,
      )
    : "";
  const fitnessNames = record.fitness?.exercises.map((item) => item.name).filter(Boolean) ?? [];
  const fitnessSummary = record.fitness
    ? summarizeText(record.fitness.summary || joinLocalized(fitnessNames, lang) || record.fitness.notes, 140)
    : "";

  return (
    <>
      <RefreshOnSave />
      <div className="flex items-center justify-between pb-2 pt-5">
        <Link
          href={{ pathname: "/calendar", query: { month: monthKey, from: date } }}
          className="-ml-1 flex h-10 items-center gap-1 rounded-full px-1 font-serif text-xl font-bold"
          aria-label={messages.day.openMonth}
        >
          {formatMonthLabel(currentDate, lang)}
          <ChevronDown className="h-5 w-5 text-ink-2" />
        </Link>
        {isToday ? null : (
          <Link href="/today" className="flex h-10 items-center rounded-full bg-surface-2 px-4 text-xs font-medium">
            {messages.calendar.backToToday}
          </Link>
        )}
      </div>

      {/* Week arrows sit beside the strip they move, so they don't read as month arrows. */}
      <div className="-mx-2 flex items-center">
        <Link
          href={dayHref(prevWeek)}
          aria-label={messages.day.prevWeek}
          className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-2 hover:bg-surface-2", !isValidDateKey(prevWeek) && "pointer-events-none opacity-30")}
        >
          <ChevronLeft className="h-5 w-5" />
        </Link>
        <div className="min-w-0 flex-1">
          <WeekSwipe prevHref={dayHref(prevWeek)} nextHref={dayHref(nextWeek)}>
            <WeekStrip week={week} selected={date} weekLabels={messages.calendar.weekLabels} />
          </WeekSwipe>
        </div>
        <Link
          href={dayHref(nextWeek)}
          aria-label={messages.day.nextWeek}
          className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-2 hover:bg-surface-2", !isValidDateKey(nextWeek) && "pointer-events-none opacity-30")}
        >
          <ChevronRight className="h-5 w-5" />
        </Link>
      </div>

      <div className="mt-6 flex items-end justify-between gap-3">
        <div className="flex items-end gap-3">
          <span className="font-numeral text-[64px] leading-[0.8] tabular-nums">{currentDate.getDate()}</span>
          <span className="whitespace-nowrap pb-0.5">
            <span className="block text-sm font-medium">{formatWeekday(currentDate, lang)}</span>
            {isToday ? <span className="block text-xs text-ink-2">{messages.dailyRecord.today}</span> : null}
          </span>
        </div>
        {weather ? (
          <div className="-mb-1 flex min-w-0 items-center gap-2" title={weather.city}>
            <div className="min-w-0 text-right">
              <p className="font-numeral text-[34px] leading-none tabular-nums">
                {weather.currentTemperature !== null
                  ? `${Math.round(weather.currentTemperature)}°`
                  : weather.temperatureHigh !== null
                    ? `${Math.round(weather.temperatureHigh)}°`
                    : "—"}
              </p>
              <p className="mt-1 truncate text-xs text-ink-2">
                {localizeWeatherSummary(weather.currentSummary ?? weather.summary, lang)}
                {weather.weatherDate === today ? "" : ` · ${weather.weatherDate.slice(5)}`}
              </p>
              {weather.temperatureHigh !== null && weather.temperatureLow !== null ? (
                <p className="truncate text-xs text-ink-2 tabular-nums">
                  {messages.weather.highLow
                    .replace("{high}", String(Math.round(weather.temperatureHigh)))
                    .replace("{low}", String(Math.round(weather.temperatureLow)))}
                </p>
              ) : null}
            </div>
            <WeatherArt kind={weatherKind(weather.currentSummary ?? weather.summary)} className="h-14 w-14 shrink-0" />
          </div>
        ) : null}
      </div>

      <div
        className={cn(
          "mt-5 flex items-center justify-between gap-3 rounded-3xl py-2 pl-4 pr-3",
          period ? "bg-period-soft" : PHASE_SOFT[cycle.phase],
        )}
      >
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-sm font-medium">
            <span className={cn("h-2 w-2 shrink-0 rounded-full", period ? "bg-period" : PHASE_SOLID[cycle.phase])} />
            {period
              ? messages.day.periodDay.replace("{day}", String(diffInCalendarDays(date, period.startDate) + 1))
              : messages.cycle.phases[cycle.phase]}
          </p>
          <p className="text-xs text-ink-2">
            {period
              ? messages.cycle.recordedPeriod
              : `${messages.day.predicted} · ${messages.calendar.cycleDay.replace("{day}", String(cycle.dayInCycle))}`}
          </p>
        </div>
        <PeriodToggle
          date={date}
          on={Boolean(period)}
          labels={{
            periodSwitch: messages.day.periodSwitch,
            periodTooLong: messages.day.periodTooLong,
            periodError: messages.day.periodError,
            networkError: messages.common.networkError,
          }}
        />
      </div>

      <div className="mt-3 space-y-3">
        <EntryBlock
          href={`/diary/${date}`}
          icon={BookOpenText}
          title={messages.dailyRecord.diaryTitle}
          meta={getMoodLabel(record.diary?.mood) || undefined}
          summary={diarySummary}
          emptyText={messages.dailyRecord.diaryEmpty}
          photos={diaryPhotos}
          filled={Boolean(record.diary) || diaryPhotos.length > 0}
        />
        <EntryBlock
          href={`/diet/${date}`}
          icon={UtensilsCrossed}
          title={messages.dailyRecord.dietTitle}
          meta={formatEstimateRange(diet?.calorieEstimate, lang) || undefined}
          summary={dietSummary}
          emptyText={messages.dailyRecord.dietEmpty}
          photos={dietPhotos}
          filled={Boolean(diet) || dietPhotos.length > 0}
        />
        <EntryBlock
          href={`/fitness/${date}`}
          icon={Dumbbell}
          title={messages.dailyRecord.fitnessTitle}
          meta={formatEstimateRange(record.fitness?.calorieEstimate, lang) || undefined}
          summary={fitnessSummary}
          emptyText={messages.dailyRecord.fitnessEmpty}
          photos={fitnessPhotos}
          filled={Boolean(record.fitness) || fitnessPhotos.length > 0}
        />
      </div>

      <div className="mt-6 flex justify-center">
        <ExportDayButton date={date} />
      </div>
    </>
  );
}

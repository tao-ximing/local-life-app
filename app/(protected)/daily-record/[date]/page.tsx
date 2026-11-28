import { parseISO } from "date-fns";
import { BookOpenText, Dumbbell, UtensilsCrossed } from "lucide-react";
import { notFound } from "next/navigation";

import { ExportDayButton } from "@/components/export-day-button";
import { PageHeader } from "@/components/page-header";
import { SummaryCard } from "@/components/summary-card";
import { isValidDateKey } from "@/lib/date";
import { formatDayTitle, formatWeekday, getMessages, getMoodLabel, joinLocalized } from "@/lib/i18n";
import { getLanguage } from "@/lib/server/i18n";
import { getDailyRecord } from "@/lib/server/queries";
import { formatEstimateRange, summarizeText } from "@/lib/utils";

export default async function DailyRecordPage({
  params,
}: {
  params: Promise<{ date: string }>;
}) {
  const { date } = await params;

  if (!isValidDateKey(date)) {
    notFound();
  }

  const lang = await getLanguage();
  const messages = getMessages(lang);
  const record = await getDailyRecord(date);
  const currentDate = parseISO(date);
  const separator = lang === "zh" ? "，" : ", ";
  const dash = lang === "zh" ? " · " : " - ";
  const dietSummary = summarizeText(
    [record.diet?.breakfast, record.diet?.lunch, record.diet?.dinner, record.diet?.snacks]
      .filter(Boolean)
      .join(separator),
    92,
  );
  const withPhotos = (text: string, count: number) => {
    if (count === 0) {
      return text;
    }

    const photos = messages.dailyRecord.photoCount.replace("{count}", String(count));
    return text ? `${text}${dash}${photos}` : photos;
  };
  const fitnessNames = record.fitness?.exercises.map((item) => item.name).filter(Boolean) ?? [];
  const fitnessSummary = summarizeText(
    record.fitness?.summary || fitnessNames.join(separator) || record.fitness?.notes || "",
    92,
  );

  return (
    <>
      <PageHeader
        title={formatDayTitle(currentDate, lang)}
        description={formatWeekday(currentDate, lang)}
        backHref="/calendar"
        backLabel={messages.meta.back}
        action={<ExportDayButton date={date} />}
      />

      <div className="space-y-3">
        <SummaryCard
          href={`/diary/${date}`}
          title={messages.dailyRecord.diaryTitle}
          summary={
            record.diary
              ? withPhotos(
                  `${record.diary.title || messages.common.untitled}${dash}${summarizeText(record.diary.content, 92)}`,
                  record.mediaCounts.diary,
                )
              : withPhotos("", record.mediaCounts.diary) || messages.dailyRecord.diaryEmpty
          }
          meta={getMoodLabel(record.diary?.mood) || messages.dailyRecord.diaryAction}
          icon={BookOpenText}
        />
        <SummaryCard
          href={`/diet/${date}`}
          title={messages.dailyRecord.dietTitle}
          summary={
            record.diet
              ? withPhotos(dietSummary || messages.dailyRecord.dietSaved, record.mediaCounts.diet)
              : withPhotos("", record.mediaCounts.diet) || messages.dailyRecord.dietEmpty
          }
          meta={
            record.diet?.calorieEstimate
              ? formatEstimateRange(record.diet.calorieEstimate, lang)
              : record.diet
                ? messages.dailyRecord.dietAction
                : messages.dailyRecord.dietAdd
          }
          icon={UtensilsCrossed}
        />
        <SummaryCard
          href={`/fitness/${date}`}
          title={messages.dailyRecord.fitnessTitle}
          summary={
            record.fitness
              ? withPhotos(fitnessSummary || messages.dailyRecord.fitnessAction, record.mediaCounts.fitness)
              : withPhotos("", record.mediaCounts.fitness) || messages.dailyRecord.fitnessEmpty
          }
          meta={
            record.fitness?.calorieEstimate
              ? formatEstimateRange(record.fitness.calorieEstimate, lang)
              : fitnessNames.length > 0
                ? joinLocalized(fitnessNames, lang)
                : messages.dailyRecord.fitnessAction
          }
          icon={Dumbbell}
        />
      </div>
    </>
  );
}

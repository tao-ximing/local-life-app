import { parseISO } from "date-fns";
import { notFound } from "next/navigation";

import { DiaryForm } from "@/components/forms/diary-form";
import { PageHeader } from "@/components/page-header";
import { isValidDateKey } from "@/lib/date";
import { formatEntryDate, getMessages } from "@/lib/i18n";
import { getLanguage } from "@/lib/server/i18n";
import { getDiary, listEntryMedia } from "@/lib/server/queries";

export default async function DiaryPage({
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
  const [diary, media] = await Promise.all([getDiary(date), listEntryMedia(date, "diary")]);

  return (
    <>
      <PageHeader
        title={messages.diary.pageTitle}
        description={formatEntryDate(parseISO(date), lang)}
        backHref={`/daily-record/${date}`}
        backLabel={messages.meta.back}
      />
      <DiaryForm recordDate={date} initialEntry={diary} initialMedia={media} />
    </>
  );
}

import { parseISO } from "date-fns";
import { notFound } from "next/navigation";

import { DiaryForm } from "@/components/forms/diary-form";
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
    <DiaryForm
      header={{
        title: messages.diary.pageTitle,
        subtitle: formatEntryDate(parseISO(date), lang),
        backHref: `/day/${date}`,
        backLabel: messages.meta.back,
      }}
      recordDate={date}
      initialEntry={diary}
      initialMedia={media}
    />
  );
}

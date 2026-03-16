import { parseISO } from "date-fns";
import { notFound } from "next/navigation";

import { DietForm } from "@/components/forms/diet-form";
import { PageHeader } from "@/components/page-header";
import { isValidDateKey } from "@/lib/date";
import { formatEntryDate, getMessages } from "@/lib/i18n";
import { getLanguage } from "@/lib/server/i18n";
import { getDiet, listEntryMedia } from "@/lib/server/queries";

export default async function DietPage({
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
  const [diet, media] = await Promise.all([getDiet(date), listEntryMedia(date, "diet")]);

  return (
    <>
      <PageHeader
        title={messages.diet.pageTitle}
        description={formatEntryDate(parseISO(date), lang)}
        backHref={`/daily-record/${date}`}
        backLabel={messages.meta.back}
      />
      <DietForm recordDate={date} initialLog={diet} initialMedia={media} />
    </>
  );
}

import { parseISO } from "date-fns";
import { notFound } from "next/navigation";

import { FitnessForm } from "@/components/forms/fitness-form";
import { PageHeader } from "@/components/page-header";
import { isValidDateKey } from "@/lib/date";
import { formatEntryDate, getMessages } from "@/lib/i18n";
import { getLanguage } from "@/lib/server/i18n";
import { getFitness, listEntryMedia } from "@/lib/server/queries";

export default async function FitnessPage({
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
  const [fitness, media] = await Promise.all([getFitness(date), listEntryMedia(date, "fitness")]);

  return (
    <>
      <PageHeader
        title={messages.fitness.pageTitle}
        description={formatEntryDate(parseISO(date), lang)}
        backHref={`/daily-record/${date}`}
        backLabel={messages.meta.back}
      />
      <FitnessForm recordDate={date} initialLog={fitness} initialMedia={media} />
    </>
  );
}

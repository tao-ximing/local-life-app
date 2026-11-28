import { parseISO } from "date-fns";
import { notFound } from "next/navigation";

import { FitnessForm } from "@/components/forms/fitness-form";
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
    <FitnessForm
      header={{
        title: messages.fitness.pageTitle,
        subtitle: formatEntryDate(parseISO(date), lang),
        backHref: `/day/${date}`,
        backLabel: messages.meta.back,
      }}
      recordDate={date}
      initialLog={fitness}
      initialMedia={media}
    />
  );
}

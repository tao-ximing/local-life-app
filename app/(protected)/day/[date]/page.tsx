import { notFound, redirect } from "next/navigation";

import { DayView } from "@/components/day-view";
import { isValidDateKey, todayKey } from "@/lib/date";
import { getLanguage } from "@/lib/server/i18n";

export default async function DayPage({ params }: { params: Promise<{ date: string }> }) {
  const { date } = await params;

  if (!isValidDateKey(date)) {
    notFound();
  }

  if (date === todayKey()) {
    redirect("/today");
  }

  return <DayView date={date} lang={await getLanguage()} />;
}

import { DayView } from "@/components/day-view";
import { todayKey } from "@/lib/date";
import { getLanguage } from "@/lib/server/i18n";

export default async function TodayPage() {
  return <DayView date={todayKey()} lang={await getLanguage()} />;
}

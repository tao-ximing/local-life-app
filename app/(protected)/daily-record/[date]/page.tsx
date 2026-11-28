import { redirect } from "next/navigation";

// Old address of the day page (bookmarks, history); the day view now lives at /day/<date>.
export default async function DailyRecordRedirect({ params }: { params: Promise<{ date: string }> }) {
  const { date } = await params;
  redirect(`/day/${date}`);
}

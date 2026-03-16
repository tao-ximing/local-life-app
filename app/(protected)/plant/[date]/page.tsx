import { redirect } from "next/navigation";

export default async function LegacyPlantPage({
  params,
}: {
  params: Promise<{ date: string }>;
}) {
  const { date } = await params;
  redirect(`/fitness/${date}`);
}

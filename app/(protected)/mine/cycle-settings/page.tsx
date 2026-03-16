import { CycleSettingsForm } from "@/components/forms/cycle-settings-form";
import { PageHeader } from "@/components/page-header";
import { getMessages } from "@/lib/i18n";
import { getLanguage } from "@/lib/server/i18n";
import { getCycleSettings, listPeriodLogs } from "@/lib/server/queries";

export default async function CycleSettingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const lang = await getLanguage();
  const messages = getMessages(lang);
  const [cycleSettings, periodLogs] = await Promise.all([getCycleSettings(), listPeriodLogs()]);
  const resolvedSearchParams = await searchParams;
  const fromCalendar = resolvedSearchParams.from === "calendar";

  return (
    <>
      <PageHeader
        title={messages.cycleSettings.title}
        description={messages.cycleSettings.description}
        backHref={fromCalendar ? "/calendar" : "/mine"}
        backLabel={messages.meta.back}
      />
      <CycleSettingsForm
        initialSettings={cycleSettings}
        initialPeriodLogs={periodLogs}
        returnPath={fromCalendar ? "/calendar" : "/mine"}
      />
    </>
  );
}

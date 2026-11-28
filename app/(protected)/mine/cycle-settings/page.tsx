import { CycleSettingsForm } from "@/components/forms/cycle-settings-form";
import { TopBar } from "@/components/ui";
import { getMessages } from "@/lib/i18n";
import { getLanguage } from "@/lib/server/i18n";
import { getCycleSettings, listPeriodLogs } from "@/lib/server/queries";

export default async function CycleSettingsPage() {
  const lang = await getLanguage();
  const messages = getMessages(lang);
  const [cycleSettings, periodLogs] = await Promise.all([getCycleSettings(), listPeriodLogs()]);

  return (
    <>
      <TopBar
        title={messages.cycleSettings.title}
        subtitle={messages.cycleSettings.description}
        backHref="/mine"
        backLabel={messages.meta.back}
      />
      <CycleSettingsForm initialSettings={cycleSettings} initialPeriodLogs={periodLogs} />
    </>
  );
}

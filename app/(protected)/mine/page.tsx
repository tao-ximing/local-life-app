import Link from "next/link";
import { ChevronRight, CloudSun, Download, FolderOpen, HeartPulse, Languages, type LucideIcon } from "lucide-react";

import { PHASE_SOLID } from "@/components/calendar/month-calendar";
import { ExportRangeSheet } from "@/components/export-panel";
import { ProfileForm } from "@/components/forms/profile-form";
import { LanguageToggle } from "@/components/language-toggle";
import { LogoutButton } from "@/components/logout-button";
import { PageTitle, SectionLabel } from "@/components/ui";
import { getCycleStatus } from "@/lib/date";
import { getMessages } from "@/lib/i18n";
import { getLanguage } from "@/lib/server/i18n";
import { getEffectiveCycleSettings, getProfile } from "@/lib/server/queries";
import { getWeatherLocation } from "@/lib/server/weather";
import { cn } from "@/lib/utils";

const rowClass = "flex w-full items-center gap-3 px-4 py-3.5 text-left";

function RowIcon({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-2">
      <Icon className="h-[18px] w-[18px]" />
    </span>
  );
}

export default async function MinePage() {
  const lang = await getLanguage();
  const messages = getMessages(lang);
  const [profile, cycle, weatherPlace] = await Promise.all([getProfile(), getEffectiveCycleSettings(), getWeatherLocation()]);
  const status = getCycleStatus(cycle.settings);

  return (
    <>
      <PageTitle>{messages.mine.title}</PageTitle>

      <div className="mt-3 flex items-center gap-4">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-ink font-serif text-xl font-bold text-paper">
          {profile.nickname.trim().slice(0, 1).toUpperCase() || "S"}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-serif text-xl font-bold">{profile.nickname}</span>
          <span className="mt-0.5 flex items-center gap-1.5 text-sm text-ink-2">
            <span className={cn("h-2 w-2 rounded-full", PHASE_SOLID[status.phase])} />
            {messages.cycle.phases[status.phase]} · {messages.calendar.cycleDay.replace("{day}", String(status.dayInCycle))}
          </span>
        </span>
      </div>

      <ProfileForm initialProfile={profile} />

      <SectionLabel>{messages.mine.cycleSection}</SectionLabel>
      <div className="rounded-3xl border border-line bg-surface">
        <Link href="/mine/cycle-settings" className={rowClass}>
          <RowIcon icon={HeartPulse} />
          <span className="min-w-0 flex-1">
            <span className="block text-[15px]">{messages.mine.cycleSettings}</span>
            <span className="block text-xs text-ink-2">
              {messages.mine.cycleSummary
                .replace("{cycle}", String(cycle.settings.cycleLength))
                .replace("{period}", String(cycle.settings.periodLength))}
            </span>
          </span>
          <ChevronRight className="h-4 w-4 text-ink-3" />
        </Link>
      </div>

      <SectionLabel>{messages.mine.dataSection}</SectionLabel>
      <div className="rounded-3xl border border-line bg-surface">
        <ExportRangeSheet className={rowClass}>
          <RowIcon icon={Download} />
          <span className="flex-1 text-[15px]">{messages.mine.export}</span>
          <ChevronRight className="h-4 w-4 text-ink-3" />
        </ExportRangeSheet>
        <Link href="/mine/files" className={cn(rowClass, "border-t border-line")}>
          <RowIcon icon={FolderOpen} />
          <span className="flex-1 text-[15px]">{messages.mine.files}</span>
          <ChevronRight className="h-4 w-4 text-ink-3" />
        </Link>
      </div>

      <SectionLabel>{messages.mine.systemSection}</SectionLabel>
      <div className="rounded-3xl border border-line bg-surface">
        <Link href="/mine/weather" className={rowClass}>
          <RowIcon icon={CloudSun} />
          <span className="flex-1 text-[15px]">{messages.weather.title}</span>
          <span className="max-w-[40%] truncate text-sm text-ink-2">{weatherPlace.name}</span>
          <ChevronRight className="h-4 w-4 text-ink-3" />
        </Link>
        <div className={cn(rowClass, "border-t border-line")}>
          <RowIcon icon={Languages} />
          <span className="flex-1 text-[15px]">{messages.language.toggleLabel}</span>
          <LanguageToggle />
        </div>
      </div>

      <div className="mt-3">
        <LogoutButton />
      </div>
    </>
  );
}

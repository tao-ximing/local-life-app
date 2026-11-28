import Link from "next/link";
import { ChevronRight, FileText, HeartPulse, UserRound } from "lucide-react";

import { LogoutButton } from "@/components/logout-button";
import { PageHeader } from "@/components/page-header";
import { getCycleStatusLabel } from "@/lib/date";
import { getMessages } from "@/lib/i18n";
import { getLanguage } from "@/lib/server/i18n";
import { getEffectiveCycleSettings, getProfile } from "@/lib/server/queries";

export default async function MinePage() {
  const lang = await getLanguage();
  const messages = getMessages(lang);
  const [profile, cycle] = await Promise.all([getProfile(), getEffectiveCycleSettings()]);
  const cycleStatus = getCycleStatusLabel(cycle.settings, lang);
  const entries = [
    { href: "/mine/profile", label: messages.mine.profile, icon: UserRound },
    { href: "/mine/cycle-settings", label: messages.mine.cycleSettings, icon: HeartPulse },
    { href: "/mine/files", label: messages.mine.files, icon: FileText },
  ];

  return (
    <>
      <PageHeader title={messages.mine.title} description={messages.mine.description} />

      <section className="app-card rounded-[30px] p-5">
        <p className="text-xs font-medium uppercase tracking-[0.22em] text-[var(--app-muted)]">
          {messages.mine.spaceLabel}
        </p>
        <h2 className="mt-3 text-xl font-semibold text-[var(--app-text)]">{profile.nickname}</h2>
        <p className="mt-2 text-sm leading-6 text-[var(--app-muted)]">
          {messages.mine.cyclePrefix}{" "}
          <span className="font-medium text-[var(--app-primary-deep)]">{cycleStatus}</span>
        </p>
      </section>

      <div className="space-y-3">
        {entries.map((entry) => {
          const Icon = entry.icon;

          return (
            <Link
              key={entry.href}
              href={entry.href}
              className="app-card flex items-center justify-between rounded-[24px] px-4 py-4 transition hover:-translate-y-0.5"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--app-primary)]/14 text-[var(--app-primary-deep)]">
                  <Icon className="h-5 w-5" />
                </div>
                <span className="text-sm font-medium text-[var(--app-text)]">{entry.label}</span>
              </div>
              <ChevronRight className="h-5 w-5 text-[var(--app-muted)]" />
            </Link>
          );
        })}
      </div>

      <LogoutButton />
    </>
  );
}

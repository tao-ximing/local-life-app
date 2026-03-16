import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ChevronRight } from "lucide-react";

export function SummaryCard({
  href,
  title,
  summary,
  meta,
  icon: Icon,
}: {
  href: string;
  title: string;
  summary: string;
  meta?: string;
  icon: LucideIcon;
}) {
  return (
    <Link href={href} className="app-card block rounded-[26px] p-4 transition hover:-translate-y-0.5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--app-primary)]/14 text-[var(--app-primary-deep)]">
          <Icon className="h-5 w-5" />
        </div>
        <ChevronRight className="mt-1 h-5 w-5 text-[var(--app-muted)]" />
      </div>
      <div className="mt-4">
        <h2 className="text-base font-semibold text-[var(--app-text)]">{title}</h2>
        <p className="mt-2 text-sm leading-6 text-[var(--app-muted)]">{summary}</p>
        {meta ? (
          <p className="mt-3 text-xs font-medium uppercase tracking-[0.18em] text-[var(--app-primary-deep)]">
            {meta}
          </p>
        ) : null}
      </div>
    </Link>
  );
}

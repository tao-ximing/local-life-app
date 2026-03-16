import Link from "next/link";
import { ChevronLeft } from "lucide-react";

export function PageHeader({
  title,
  description,
  backHref,
  backLabel = "Go back",
  action,
}: {
  title: string;
  description?: string;
  backHref?: string;
  backLabel?: string;
  action?: React.ReactNode;
}) {
  return (
    <header className="mb-4 flex items-start justify-between gap-3">
      <div className="flex items-start gap-3">
        {backHref ? (
          <Link
            href={backHref}
            className="mt-1 flex h-9 w-9 items-center justify-center rounded-full bg-white/80 text-[var(--app-text)] shadow-sm ring-1 ring-[var(--app-line)] transition hover:bg-white"
            aria-label={backLabel}
          >
            <ChevronLeft className="h-5 w-5" />
          </Link>
        ) : null}
        <div>
          <h1 className="page-title text-[2rem] font-semibold leading-none text-[var(--app-text)]">
            {title}
          </h1>
          {description ? (
            <p className="mt-1 text-sm text-[var(--app-muted)]">{description}</p>
          ) : null}
        </div>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </header>
  );
}

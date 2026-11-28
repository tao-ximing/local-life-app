"use client";

import { RefreshCw, Sparkles } from "lucide-react";

import { useLanguage } from "@/components/providers/language-provider";
import { buttonStyles } from "@/components/ui";
import { localizeEstimateSummary } from "@/lib/i18n";
import type { CalorieEstimate } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Calorie estimate panel shared by the diet and fitness forms. */
export function EstimateCard({
  label,
  estimate,
  methodLabel,
  emptyText,
  privacyText,
  buttonLabel,
  retryLabel,
  estimatingLabel,
  unit,
  staleLabel,
  isEstimating,
  onEstimate,
}: {
  label: string;
  estimate: CalorieEstimate | null;
  methodLabel?: string;
  emptyText: string;
  privacyText: string;
  buttonLabel: string;
  retryLabel: string;
  estimatingLabel: string;
  unit: string;
  /** Shown when the inputs changed after this estimate was made. */
  staleLabel?: string;
  isEstimating: boolean;
  onEstimate: () => void;
}) {
  const { lang } = useLanguage();
  const hasRange = estimate !== null && estimate.low !== null && estimate.high !== null;

  return (
    <div className="rounded-3xl bg-accent-soft p-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-medium text-accent">{label}</p>
        {staleLabel && hasRange ? (
          <span className="rounded-full bg-ovulation-soft px-2 py-0.5 text-[11px] text-ink">{staleLabel}</span>
        ) : methodLabel && hasRange ? (
          <span className="rounded-full bg-surface/70 px-2 py-0.5 text-[11px] text-ink-2">{methodLabel}</span>
        ) : null}
      </div>

      {hasRange ? (
        <p className="mt-2 font-numeral text-[44px] leading-none tabular-nums">
          {estimate.low}
          <span className="text-ink-3">–</span>
          {estimate.high}
          <span className="ml-2 font-sans text-sm text-ink-2">{unit}</span>
        </p>
      ) : (
        <p className="mt-2 text-sm leading-6 text-ink-2">{emptyText}</p>
      )}

      {hasRange && estimate.summary ? (
        <p className="mt-3 text-sm leading-6 text-ink-2">{localizeEstimateSummary(estimate.summary, lang)}</p>
      ) : null}

      <div className="mt-4 flex items-center justify-between gap-3">
        <p className="text-[11px] leading-4 text-ink-2/80">{hasRange ? "" : privacyText}</p>
        <button
          type="button"
          onClick={onEstimate}
          disabled={isEstimating}
          className={cn(buttonStyles.soft, "shrink-0 bg-surface")}
        >
          {hasRange ? (
            <RefreshCw className={cn("h-4 w-4", isEstimating && "animate-spin")} />
          ) : (
            <Sparkles className={cn("h-4 w-4", isEstimating && "animate-pulse")} />
          )}
          {isEstimating ? estimatingLabel : hasRange ? retryLabel : buttonLabel}
        </button>
      </div>
    </div>
  );
}

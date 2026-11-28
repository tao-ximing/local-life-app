"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { safeFetch } from "@/lib/safe-fetch";
import { cn } from "@/lib/utils";

type Labels = { periodSwitch: string; periodTooLong: string; periodError: string; networkError: string };

/**
 * "This day is a period day" switch on the day view. Labels come from the
 * server-rendered day view, so the switch doesn't depend on client context.
 */
export function PeriodToggle({ date, on, labels }: { date: string; on: boolean; labels: Labels }) {
  const router = useRouter();
  const [optimistic, setOptimistic] = useState<boolean | null>(null);
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();
  const checked = optimistic ?? on;

  async function toggle() {
    const next = !checked;
    setError("");
    setOptimistic(next);

    const response = await safeFetch("/api/period-days", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date, on: next }),
    });

    if (!response.ok) {
      setOptimistic(null);
      const payload = (await response.json().catch(() => null)) as { code?: string } | null;
      setError(
        payload?.code === "too_long"
          ? labels.periodTooLong
          : response.status === 503
            ? labels.networkError
            : labels.periodError,
      );
      return;
    }

    startTransition(() => {
      router.refresh();
      setOptimistic(null);
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={labels.periodSwitch}
        onClick={toggle}
        disabled={isPending}
        className="flex h-10 items-center gap-2 pl-2 text-sm font-medium"
      >
        <span className={cn(checked ? "text-period" : "text-ink-2")}>{labels.periodSwitch}</span>
        <span
          className={cn(
            "relative h-7 w-12 rounded-full transition",
            checked ? "bg-period" : "bg-surface-2 ring-1 ring-line",
          )}
        >
          <span
            className={cn(
              "absolute top-1 h-5 w-5 rounded-full bg-surface shadow-sm transition-all",
              checked ? "left-6" : "left-1",
            )}
          />
        </span>
      </button>
      {error ? (
        <p role="alert" className="max-w-56 text-right text-xs leading-5 text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

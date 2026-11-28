"use client";

import { Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";

import { ImageUploader } from "@/components/image-uploader";
import { useLanguage } from "@/components/providers/language-provider";
import type { CalorieEstimate, DietLog, EntryMediaItem } from "@/lib/types";
import { formatEstimateRange } from "@/lib/utils";

const ESTIMATE_REQUEST_TIMEOUT_MS = 45000;

function MealField({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (nextValue: string) => void;
  placeholder: string;
}) {
  return (
    <div className="app-card rounded-[24px] p-4">
      <label className="mb-2 block text-sm font-medium text-[var(--app-text)]">{label}</label>
      <textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="min-h-24 w-full resize-none border-none bg-transparent text-sm leading-6 text-[var(--app-text)] placeholder:text-[var(--app-muted)]/45"
        placeholder={placeholder}
      />
    </div>
  );
}

export function DietForm({
  recordDate,
  initialLog,
  initialMedia,
}: {
  recordDate: string;
  initialLog: DietLog | null;
  initialMedia: EntryMediaItem[];
}) {
  const router = useRouter();
  const { lang, messages } = useLanguage();
  const [form, setForm] = useState({
    breakfast: initialLog?.breakfast ?? "",
    lunch: initialLog?.lunch ?? "",
    dinner: initialLog?.dinner ?? "",
    snacks: initialLog?.snacks ?? "",
    notes: initialLog?.notes ?? "",
  });
  const [estimate, setEstimate] = useState<CalorieEstimate | null>(initialLog?.calorieEstimate ?? null);
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();
  const [isEstimating, setIsEstimating] = useState(false);
  // Bumped on every edit that affects the estimate. A response for an older
  // revision is discarded so it can't overwrite edits made while waiting.
  const revisionRef = useRef(0);

  function updateFormField(field: keyof typeof form, value: string) {
    revisionRef.current += 1;
    setEstimate(null);
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function handleEstimate() {
    setError("");
    setEstimate(null);
    setIsEstimating(true);
    const revision = revisionRef.current;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), ESTIMATE_REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(`/api/diet/${recordDate}/estimate`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(form),
        signal: controller.signal,
      });

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { message?: string } | null;
        setError(payload?.message || (response.status === 400 ? messages.diet.estimateEmpty : messages.diet.estimateError));
        return;
      }

      const payload = (await response.json()) as { estimate: CalorieEstimate };

      if (revision !== revisionRef.current) {
        setError(messages.diet.estimateStale);
        return;
      }

      setEstimate(payload.estimate);
    } catch {
      setEstimate(null);
      setError(messages.diet.estimateError);
    } finally {
      window.clearTimeout(timeoutId);
      setIsEstimating(false);
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const response = await fetch(`/api/diet/${recordDate}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        ...form,
        calorieEstimate: estimate,
      }),
    });

    if (!response.ok) {
      setError(messages.diet.error);
      return;
    }

    startTransition(() => {
      router.push(`/daily-record/${recordDate}`);
      router.refresh();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <MealField
        label={messages.diet.breakfast}
        value={form.breakfast}
        onChange={(value) => updateFormField("breakfast", value)}
        placeholder={messages.diet.breakfastPlaceholder}
      />
      <MealField
        label={messages.diet.lunch}
        value={form.lunch}
        onChange={(value) => updateFormField("lunch", value)}
        placeholder={messages.diet.lunchPlaceholder}
      />
      <MealField
        label={messages.diet.dinner}
        value={form.dinner}
        onChange={(value) => updateFormField("dinner", value)}
        placeholder={messages.diet.dinnerPlaceholder}
      />
      <MealField
        label={messages.diet.snacks}
        value={form.snacks}
        onChange={(value) => updateFormField("snacks", value)}
        placeholder={messages.diet.snacksPlaceholder}
      />

      <div className="app-card rounded-[24px] p-4">
        <label className="mb-2 block text-sm font-medium text-[var(--app-text)]">{messages.diet.notes}</label>
        <textarea
          value={form.notes}
          onChange={(event) => updateFormField("notes", event.target.value)}
          className="min-h-28 w-full resize-none border-none bg-transparent text-sm leading-6 text-[var(--app-text)] placeholder:text-[var(--app-muted)]/45"
          placeholder={messages.diet.notesPlaceholder}
        />
      </div>

      <div className="app-card rounded-[24px] p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-[var(--app-text)]">{messages.diet.estimateLabel}</p>
            <p className="mt-1 text-sm text-[var(--app-muted)]">
              {estimate
                ? `${formatEstimateRange(estimate, lang)} / ${
                    estimate.method === "ai" ? messages.diet.estimateMethodAi : messages.diet.estimateMethodHeuristic
                  }`
                : messages.diet.estimateEmpty}
            </p>
            {estimate?.summary ? (
              <p className="mt-2 text-xs leading-5 text-[var(--app-muted)]">{estimate.summary}</p>
            ) : null}
            {!estimate ? (
              <p className="mt-2 text-xs leading-5 text-[var(--app-muted)]">{messages.diet.estimatePrivacy}</p>
            ) : null}
          </div>
          {!estimate ? (
            <button
              type="button"
              onClick={handleEstimate}
              disabled={isEstimating}
              className="inline-flex items-center gap-2 rounded-full bg-[var(--app-primary)]/12 px-4 py-2 text-sm font-medium text-[var(--app-primary-deep)] transition hover:bg-[var(--app-primary)]/18 disabled:opacity-60"
            >
              <Sparkles className="h-4 w-4" />
              {isEstimating ? messages.common.estimating : messages.diet.estimateButton}
            </button>
          ) : null}
        </div>
      </div>

      {error ? (
        <p
          className="rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-500"
          role="alert"
          aria-live="polite"
        >
          {error}
        </p>
      ) : null}

      <ImageUploader recordDate={recordDate} entryType="diet" initialItems={initialMedia} />

      <button
        type="submit"
        disabled={isPending || isEstimating}
        className="soft-ring w-full rounded-2xl bg-[var(--app-primary)] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[var(--app-primary-deep)] disabled:opacity-70"
      >
        {isPending ? messages.diet.saving : messages.diet.save}
      </button>
    </form>
  );
}

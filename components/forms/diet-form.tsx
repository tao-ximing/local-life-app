"use client";

import { useRef, useState } from "react";

import { ImageUploader } from "@/components/image-uploader";
import { EstimateCard } from "@/components/estimate-card";
import { useLanguage } from "@/components/providers/language-provider";
import { AutoTextarea, ErrorNote, SaveIndicator, SectionLabel, TopBar, type EditorHeader } from "@/components/ui";
import type { CalorieEstimate, DietLog, EntryMediaItem } from "@/lib/types";
import { cn } from "@/lib/utils";
import { sendJson } from "@/lib/safe-fetch";
import { useAutosave } from "@/lib/use-autosave";

const ESTIMATE_REQUEST_TIMEOUT_MS = 45000;

export function DietForm({
  header,
  recordDate,
  initialLog,
  initialMedia,
}: {
  header: EditorHeader;
  recordDate: string;
  initialLog: DietLog | null;
  initialMedia: EntryMediaItem[];
}) {
  const { messages } = useLanguage();
  const [form, setForm] = useState({
    breakfast: initialLog?.breakfast ?? "",
    lunch: initialLog?.lunch ?? "",
    dinner: initialLog?.dinner ?? "",
    snacks: initialLog?.snacks ?? "",
    notes: initialLog?.notes ?? "",
  });
  const [estimate, setEstimate] = useState<CalorieEstimate | null>(initialLog?.calorieEstimate ?? null);
  // The estimate is kept when the meals change afterwards, but marked as out of date.
  const [estimateStale, setEstimateStale] = useState(false);
  const [estimateError, setEstimateError] = useState("");
  const [isEstimating, setIsEstimating] = useState(false);
  const revisionRef = useRef(0);
  const { status, retry } = useAutosave(
    `/api/diet/${recordDate}`,
    { ...form, calorieEstimate: estimate },
    (value, { keepalive }) => sendJson(`/api/diet/${recordDate}`, "PUT", value, keepalive),
    {
      draft: true,
      onRestore: ({ calorieEstimate, ...fields }) => {
        setForm(fields);
        setEstimate(calorieEstimate);
      },
    },
  );

  function updateFormField(field: keyof typeof form, value: string) {
    revisionRef.current += 1;
    setEstimateStale(estimate !== null);
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function handleEstimate() {
    setEstimateError("");
    setIsEstimating(true);
    const revision = revisionRef.current;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), ESTIMATE_REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(`/api/diet/${recordDate}/estimate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
        signal: controller.signal,
      });

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { message?: string } | null;
        setEstimateError(
          payload?.message || (response.status === 400 ? messages.diet.estimateEmpty : messages.diet.estimateError),
        );
        return;
      }

      const payload = (await response.json()) as { estimate: CalorieEstimate };
      setEstimate(payload.estimate);
      // Meals edited while waiting: keep the result, flag it.
      setEstimateStale(revision !== revisionRef.current);
    } catch {
      setEstimateError(messages.diet.estimateError);
    } finally {
      window.clearTimeout(timeoutId);
      setIsEstimating(false);
    }
  }

  const meals = [
    ["breakfast", messages.diet.breakfast, messages.diet.breakfastPlaceholder],
    ["lunch", messages.diet.lunch, messages.diet.lunchPlaceholder],
    ["dinner", messages.diet.dinner, messages.diet.dinnerPlaceholder],
    ["snacks", messages.diet.snacks, messages.diet.snacksPlaceholder],
  ] as const;

  return (
    <div>
      <TopBar
        {...header}
        actions={<SaveIndicator status={status} labels={messages.autosave} onRetry={retry} />}
      />
      <div className="mt-4 rounded-3xl border border-line bg-surface">
        {meals.map(([field, label, placeholder], index) => (
          <label key={field} className={cn("block px-4 py-3", index > 0 && "border-t border-line")}>
            <span className="block text-xs font-medium text-ink-2">{label}</span>
            <AutoTextarea
              value={form[field]}
              onChange={(event) => updateFormField(field, event.target.value)}
              placeholder={placeholder}
              minRows={1}
              className="mt-1 min-h-10 py-2"
            />
          </label>
        ))}
      </div>

      <SectionLabel>{messages.diet.notes}</SectionLabel>
      <AutoTextarea
        value={form.notes}
        onChange={(event) => updateFormField("notes", event.target.value)}
        placeholder={messages.diet.notesPlaceholder}
        minRows={2}
        className="rounded-3xl border border-line bg-surface px-4 py-3"
      />

      <div className="mt-6">
        <EstimateCard
          label={messages.diet.estimateLabel}
          estimate={estimate}
          methodLabel={estimate?.method === "ai" ? messages.diet.estimateMethodAi : messages.diet.estimateMethodHeuristic}
          emptyText={messages.diet.estimateEmpty}
          privacyText={messages.diet.estimatePrivacy}
          buttonLabel={messages.diet.estimateButton}
          retryLabel={messages.common.reestimate}
          estimatingLabel={messages.common.estimating}
          unit={messages.common.calories}
          staleLabel={estimateStale ? messages.common.estimateOutdated : undefined}
          isEstimating={isEstimating}
          onEstimate={handleEstimate}
        />
      </div>

      {estimateError ? (
        <div className="mt-3">
          <ErrorNote>{estimateError}</ErrorNote>
        </div>
      ) : null}

      <ImageUploader recordDate={recordDate} entryType="diet" initialItems={initialMedia} />
    </div>
  );
}

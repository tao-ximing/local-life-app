"use client";

import { Plus, Sparkles, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";

import { ImageUploader } from "@/components/image-uploader";
import { useLanguage } from "@/components/providers/language-provider";
import type {
  CalorieEstimate,
  EntryMediaItem,
  FitnessExercise,
  FitnessExerciseType,
  FitnessLog,
} from "@/lib/types";
import { formatEstimateRange } from "@/lib/utils";

const ESTIMATE_REQUEST_TIMEOUT_MS = 45000;

function createDraftExercise(exerciseType: FitnessExerciseType): FitnessExercise {
  const id =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `draft-exercise-${Date.now()}-${Math.random().toString(16).slice(2)}`;

  return {
    id,
    name: "",
    exerciseType,
    repetitions: null,
    sets: null,
    durationMinutes: null,
    weightKg: null,
    durationSeconds: null,
    caloriesLow: null,
    caloriesHigh: null,
  };
}

export function FitnessForm({
  recordDate,
  initialLog,
  initialMedia,
}: {
  recordDate: string;
  initialLog: FitnessLog | null;
  initialMedia: EntryMediaItem[];
}) {
  const router = useRouter();
  const { lang, messages } = useLanguage();
  const [summary, setSummary] = useState(initialLog?.summary ?? "");
  const [notes, setNotes] = useState(initialLog?.notes ?? "");
  const [exercises, setExercises] = useState<FitnessExercise[]>(initialLog?.exercises ?? []);
  const [estimate, setEstimate] = useState<CalorieEstimate | null>(initialLog?.calorieEstimate ?? null);
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();
  const [isEstimating, setIsEstimating] = useState(false);
  // Bumped on every edit that affects the estimate. A response for an older
  // revision is discarded so it can't overwrite edits made while waiting.
  const revisionRef = useRef(0);

  function addExercise(exerciseType: FitnessExerciseType) {
    revisionRef.current += 1;
    setEstimate(null);
    setExercises((current) => [...current, createDraftExercise(exerciseType)]);
  }

  function updateExercise(id: string, nextValue: Partial<FitnessExercise>) {
    revisionRef.current += 1;
    setEstimate(null);
    setExercises((current) =>
      current.map((exercise) =>
        exercise.id === id
          ? {
              ...exercise,
              ...nextValue,
              caloriesLow: null,
              caloriesHigh: null,
            }
          : exercise,
      ),
    );
  }

  function removeExercise(id: string) {
    revisionRef.current += 1;
    setEstimate(null);
    setExercises((current) => current.filter((exercise) => exercise.id !== id));
  }

  async function handleEstimate() {
    setError("");
    setIsEstimating(true);
    const revision = revisionRef.current;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), ESTIMATE_REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(`/api/fitness/${recordDate}/estimate`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          summary,
          notes,
          exercises,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        setError(response.status === 400 ? messages.fitness.estimateEmpty : messages.fitness.estimateError);
        return;
      }

      const payload = (await response.json()) as {
        exercises: FitnessExercise[];
        estimate: CalorieEstimate | null;
      };

      if (revision !== revisionRef.current) {
        setError(messages.fitness.estimateStale);
        return;
      }

      setExercises(payload.exercises);
      setEstimate(payload.estimate);
    } catch {
      setError(messages.fitness.estimateError);
    } finally {
      window.clearTimeout(timeoutId);
      setIsEstimating(false);
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const response = await fetch(`/api/fitness/${recordDate}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        summary,
        notes,
        exercises,
        calorieEstimate: estimate,
      }),
    });

    if (!response.ok) {
      setError(messages.fitness.error);
      return;
    }

    startTransition(() => {
      router.push(`/daily-record/${recordDate}`);
      router.refresh();
    });
  }

  function renderExerciseCard(exercise: FitnessExercise) {
    return (
      <div key={exercise.id} className="rounded-[24px] bg-[var(--app-surface)] px-4 py-4">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1 space-y-3">
            <input
              value={exercise.name}
              onChange={(event) => updateExercise(exercise.id, { name: event.target.value })}
              className="w-full rounded-2xl border border-[var(--app-line)] bg-white px-4 py-3 text-sm text-[var(--app-text)] placeholder:text-[var(--app-muted)]/45"
              placeholder={messages.fitness.exerciseNamePlaceholder}
            />

            {exercise.exerciseType === "cardio" ? (
              <div className="grid grid-cols-[1fr_auto] gap-3">
                <input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  value={exercise.durationMinutes ?? ""}
                  onChange={(event) =>
                    updateExercise(exercise.id, {
                      durationMinutes: event.target.value ? Number(event.target.value) : null,
                    })
                  }
                  className="rounded-2xl border border-[var(--app-line)] bg-white px-3 py-3 text-sm text-[var(--app-text)]"
                  placeholder={messages.fitness.duration}
                />
                <div className="flex items-center rounded-2xl border border-[var(--app-line)] bg-white px-4 text-sm font-medium text-[var(--app-muted)]">
                  {messages.fitness.durationUnit}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="number"
                    inputMode="numeric"
                    min="0"
                    value={exercise.sets ?? ""}
                    onChange={(event) =>
                      updateExercise(exercise.id, {
                        sets: event.target.value ? Number(event.target.value) : null,
                      })
                    }
                    className="rounded-2xl border border-[var(--app-line)] bg-white px-3 py-3 text-sm text-[var(--app-text)]"
                    placeholder={messages.fitness.sets}
                  />
                  <input
                    type="number"
                    inputMode="numeric"
                    min="0"
                    value={exercise.repetitions ?? ""}
                    onChange={(event) =>
                      updateExercise(exercise.id, {
                        repetitions: event.target.value ? Number(event.target.value) : null,
                      })
                    }
                    className="rounded-2xl border border-[var(--app-line)] bg-white px-3 py-3 text-sm text-[var(--app-text)]"
                    placeholder={messages.fitness.reps}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <input
                    value={exercise.weightKg ?? ""}
                    onChange={(event) =>
                      updateExercise(exercise.id, {
                        weightKg: event.target.value || null,
                      })
                    }
                    className="rounded-2xl border border-[var(--app-line)] bg-white px-3 py-3 text-sm text-[var(--app-text)]"
                    placeholder={messages.fitness.weight}
                  />
                  <input
                    type="number"
                    inputMode="numeric"
                    min="0"
                    value={exercise.durationSeconds ?? ""}
                    onChange={(event) =>
                      updateExercise(exercise.id, {
                        durationSeconds: event.target.value ? Number(event.target.value) : null,
                      })
                    }
                    className="rounded-2xl border border-[var(--app-line)] bg-white px-3 py-3 text-sm text-[var(--app-text)]"
                    placeholder={messages.fitness.seconds}
                  />
                </div>
              </div>
            )}

            {exercise.caloriesLow !== null && exercise.caloriesHigh !== null ? (
              <p className="text-xs font-medium text-[var(--app-primary-deep)]">
                {formatEstimateRange(
                  {
                    low: exercise.caloriesLow,
                    high: exercise.caloriesHigh,
                    summary: "",
                    method: "formula",
                  },
                  lang,
                )}
              </p>
            ) : null}
          </div>

          <button
            type="button"
            onClick={() => removeExercise(exercise.id)}
            className="shrink-0 rounded-full p-2 text-[var(--app-muted)] transition hover:bg-rose-50 hover:text-rose-500"
            aria-label={messages.todo.deleteAria}
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  function renderSection(exerciseType: FitnessExerciseType) {
    const sectionExercises = exercises.filter((exercise) => exercise.exerciseType === exerciseType);
    const title = exerciseType === "cardio" ? messages.fitness.cardio : messages.fitness.strength;
    const hint = exerciseType === "cardio" ? messages.fitness.cardioHint : messages.fitness.strengthHint;
    const emptyText = exerciseType === "cardio" ? messages.fitness.emptyCardio : messages.fitness.emptyStrength;
    const addLabel = exerciseType === "cardio" ? messages.fitness.addCardio : messages.fitness.addStrength;

    return (
      <div className="rounded-[24px] bg-[var(--app-surface)]/55 p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-[var(--app-text)]">{title}</p>
            <p className="mt-1 text-xs leading-5 text-[var(--app-muted)]">{hint}</p>
          </div>
          <button
            type="button"
            onClick={() => addExercise(exerciseType)}
            className="inline-flex items-center gap-2 rounded-full bg-[var(--app-primary)]/12 px-4 py-2 text-sm font-medium text-[var(--app-primary-deep)]"
          >
            <Plus className="h-4 w-4" />
            {addLabel}
          </button>
        </div>

        {sectionExercises.length > 0 ? (
          <div className="mt-4 space-y-3">{sectionExercises.map((exercise) => renderExerciseCard(exercise))}</div>
        ) : (
          <p className="mt-4 rounded-2xl border border-dashed border-[var(--app-line)] bg-white/70 px-4 py-4 text-sm leading-6 text-[var(--app-muted)]">
            {emptyText}
          </p>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="app-card rounded-[28px] p-5">
        <label className="mb-2 block text-sm font-medium text-[var(--app-text)]">
          {messages.fitness.summary}
        </label>
        <textarea
          value={summary}
          onChange={(event) => setSummary(event.target.value)}
          className="min-h-24 w-full resize-none border-none bg-transparent text-sm leading-6 text-[var(--app-text)] placeholder:text-[var(--app-muted)]/45"
          placeholder={messages.fitness.summaryPlaceholder}
        />

        <label className="mb-2 mt-4 block text-sm font-medium text-[var(--app-text)]">
          {messages.fitness.notes}
        </label>
        <textarea
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          className="min-h-28 w-full resize-none border-none bg-transparent text-sm leading-6 text-[var(--app-text)] placeholder:text-[var(--app-muted)]/45"
          placeholder={messages.fitness.notesPlaceholder}
        />
      </div>

      <div className="app-card rounded-[28px] p-5">
        <p className="text-sm font-semibold text-[var(--app-text)]">{messages.fitness.exercises}</p>
        <div className="mt-4 space-y-4">
          {renderSection("cardio")}
          {renderSection("strength")}
        </div>
      </div>

      <div className="app-card rounded-[24px] p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-[var(--app-text)]">{messages.fitness.estimateLabel}</p>
            <p className="mt-1 text-sm text-[var(--app-muted)]">
              {estimate ? formatEstimateRange(estimate, lang) : messages.fitness.estimateEmpty}
            </p>
            {estimate?.summary ? (
              <p className="mt-2 text-xs leading-5 text-[var(--app-muted)]">{estimate.summary}</p>
            ) : null}
            {!estimate ? (
              <p className="mt-2 text-xs leading-5 text-[var(--app-muted)]">{messages.fitness.estimatePrivacy}</p>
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
              {isEstimating ? messages.common.estimating : messages.fitness.estimateButton}
            </button>
          ) : null}
        </div>
      </div>

      <ImageUploader recordDate={recordDate} entryType="fitness" initialItems={initialMedia} />

      {error ? <p className="rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-500">{error}</p> : null}

      <button
        type="submit"
        disabled={isPending || isEstimating}
        className="soft-ring w-full rounded-2xl bg-[var(--app-primary)] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[var(--app-primary-deep)] disabled:opacity-70"
      >
        {isPending ? messages.fitness.saving : messages.fitness.save}
      </button>
    </form>
  );
}

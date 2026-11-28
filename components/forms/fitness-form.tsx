"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";

import { ImageUploader } from "@/components/image-uploader";
import { EstimateCard } from "@/components/estimate-card";
import { useLanguage } from "@/components/providers/language-provider";
import { AutoTextarea, ErrorNote, IconButton, SaveIndicator, SectionLabel, TopBar, UnitInput, buttonStyles, type EditorHeader } from "@/components/ui";
import type {
  CalorieEstimate,
  EntryMediaItem,
  FitnessExercise,
  FitnessExerciseType,
  FitnessLog,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import { sendJson } from "@/lib/safe-fetch";
import { useAutosave } from "@/lib/use-autosave";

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
  header,
  recordDate,
  initialLog,
  initialMedia,
}: {
  header: EditorHeader;
  recordDate: string;
  initialLog: FitnessLog | null;
  initialMedia: EntryMediaItem[];
}) {
  const { messages } = useLanguage();
  const [summary, setSummary] = useState(initialLog?.summary ?? "");
  const [notes, setNotes] = useState(initialLog?.notes ?? "");
  const [exercises, setExercises] = useState<FitnessExercise[]>(initialLog?.exercises ?? []);
  const [estimate, setEstimate] = useState<CalorieEstimate | null>(initialLog?.calorieEstimate ?? null);
  // The estimate is kept when exercises change afterwards, but marked as out of date.
  const [estimateStale, setEstimateStale] = useState(false);
  const [estimateError, setEstimateError] = useState("");
  const [isEstimating, setIsEstimating] = useState(false);
  const revisionRef = useRef(0);
  const { status, retry } = useAutosave(
    `/api/fitness/${recordDate}`,
    { summary, notes, exercises, calorieEstimate: estimate },
    (value, { keepalive }) => sendJson(`/api/fitness/${recordDate}`, "PUT", value, keepalive),
    {
      draft: true,
      onRestore: (saved) => {
        setSummary(saved.summary);
        setNotes(saved.notes);
        setExercises(saved.exercises);
        setEstimate(saved.calorieEstimate);
      },
    },
  );

  function exercisesChanged() {
    revisionRef.current += 1;
    setEstimateStale(estimate !== null);
  }

  function addExercise(exerciseType: FitnessExerciseType) {
    exercisesChanged();
    setExercises((current) => [...current, createDraftExercise(exerciseType)]);
  }

  function updateExercise(id: string, nextValue: Partial<FitnessExercise>) {
    exercisesChanged();
    setExercises((current) =>
      current.map((exercise) =>
        exercise.id === id ? { ...exercise, ...nextValue, caloriesLow: null, caloriesHigh: null } : exercise,
      ),
    );
  }

  function removeExercise(id: string) {
    exercisesChanged();
    setExercises((current) => current.filter((exercise) => exercise.id !== id));
  }

  async function handleEstimate() {
    setEstimateError("");
    setIsEstimating(true);
    const revision = revisionRef.current;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), ESTIMATE_REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(`/api/fitness/${recordDate}/estimate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ summary, notes, exercises }),
        signal: controller.signal,
      });

      if (!response.ok) {
        setEstimateError(response.status === 400 ? messages.fitness.estimateEmpty : messages.fitness.estimateError);
        return;
      }

      const payload = (await response.json()) as { exercises: FitnessExercise[]; estimate: CalorieEstimate | null };

      if (revision !== revisionRef.current) {
        // Exercises edited while waiting: keep the edits, keep the total but flag it.
        setEstimate(payload.estimate);
        setEstimateStale(true);
        return;
      }

      setExercises(payload.exercises);
      setEstimate(payload.estimate);
      setEstimateStale(false);
    } catch {
      setEstimateError(messages.fitness.estimateError);
    } finally {
      window.clearTimeout(timeoutId);
      setIsEstimating(false);
    }
  }

  const numberValue = (value: string) => (value ? Number(value) : null);

  function renderExercise(exercise: FitnessExercise, index: number) {
    return (
      <div key={exercise.id} className={cn("px-4 py-3", index > 0 && "border-t border-line")}>
        <div className="flex items-center gap-2">
          <input
            value={exercise.name}
            onChange={(event) => updateExercise(exercise.id, { name: event.target.value })}
            className="h-10 min-w-0 flex-1 bg-transparent text-base font-medium"
            placeholder={messages.fitness.exerciseNamePlaceholder}
            aria-label={messages.fitness.exerciseName}
          />
          {exercise.caloriesLow !== null && exercise.caloriesHigh !== null ? (
            <span className="shrink-0 text-xs text-accent tabular-nums">
              {exercise.caloriesLow}–{exercise.caloriesHigh} {messages.common.calories}
            </span>
          ) : null}
          <IconButton label={messages.fitness.deleteExercise} onClick={() => removeExercise(exercise.id)} className="-mr-2 text-ink-3">
            <Trash2 className="h-4 w-4" />
          </IconButton>
        </div>

        {exercise.exerciseType === "cardio" ? (
          <div className="mt-2 grid grid-cols-2 gap-2">
            <UnitInput
              unit={messages.fitness.durationUnit}
              type="number"
              inputMode="numeric"
              min="0"
              value={exercise.durationMinutes ?? ""}
              onChange={(event) => updateExercise(exercise.id, { durationMinutes: numberValue(event.target.value) })}
              placeholder="30"
              aria-label={messages.fitness.duration}
            />
          </div>
        ) : (
          <div className="mt-2 grid grid-cols-2 gap-2">
            <UnitInput
              unit={messages.fitness.setsUnit}
              type="number"
              inputMode="numeric"
              min="0"
              value={exercise.sets ?? ""}
              onChange={(event) => updateExercise(exercise.id, { sets: numberValue(event.target.value) })}
              placeholder="3"
              aria-label={messages.fitness.sets}
            />
            <UnitInput
              unit={messages.fitness.repsUnit}
              type="number"
              inputMode="numeric"
              min="0"
              value={exercise.repetitions ?? ""}
              onChange={(event) => updateExercise(exercise.id, { repetitions: numberValue(event.target.value) })}
              placeholder="12"
              aria-label={messages.fitness.reps}
            />
            <UnitInput
              unit="kg"
              inputMode="text"
              value={exercise.weightKg ?? ""}
              onChange={(event) => updateExercise(exercise.id, { weightKg: event.target.value || null })}
              placeholder="40,50"
              aria-label={messages.fitness.weight}
            />
            <UnitInput
              unit={messages.fitness.secondsUnit}
              type="number"
              inputMode="numeric"
              min="0"
              value={exercise.durationSeconds ?? ""}
              onChange={(event) => updateExercise(exercise.id, { durationSeconds: numberValue(event.target.value) })}
              placeholder="—"
              aria-label={messages.fitness.seconds}
            />
          </div>
        )}
      </div>
    );
  }

  function renderSection(exerciseType: FitnessExerciseType) {
    const sectionExercises = exercises.filter((exercise) => exercise.exerciseType === exerciseType);
    const isCardio = exerciseType === "cardio";

    return (
      <section>
        <SectionLabel
          aside={
            <button type="button" onClick={() => addExercise(exerciseType)} className={cn(buttonStyles.soft, "-my-2 px-3")}>
              <Plus className="h-4 w-4" />
              {isCardio ? messages.fitness.addCardio : messages.fitness.addStrength}
            </button>
          }
        >
          {isCardio ? messages.fitness.cardio : messages.fitness.strength}
        </SectionLabel>
        {sectionExercises.length > 0 ? (
          <div className="rounded-3xl border border-line bg-surface">{sectionExercises.map(renderExercise)}</div>
        ) : (
          <button
            type="button"
            onClick={() => addExercise(exerciseType)}
            className="w-full rounded-3xl border border-dashed border-line px-4 py-4 text-left text-sm leading-6 text-ink-2"
          >
            {isCardio ? messages.fitness.emptyCardio : messages.fitness.emptyStrength}
          </button>
        )}
      </section>
    );
  }

  return (
    <div>
      <TopBar
        {...header}
        actions={<SaveIndicator status={status} labels={messages.autosave} onRetry={retry} />}
      />
      <AutoTextarea
        value={summary}
        onChange={(event) => setSummary(event.target.value)}
        placeholder={messages.fitness.summaryPlaceholder}
        aria-label={messages.fitness.summary}
        minRows={1}
        className="mt-4 min-h-11 py-1.5 font-serif text-[22px] font-bold leading-snug"
      />

      {renderSection("cardio")}
      {renderSection("strength")}

      <SectionLabel>{messages.fitness.notes}</SectionLabel>
      <AutoTextarea
        value={notes}
        onChange={(event) => setNotes(event.target.value)}
        placeholder={messages.fitness.notesPlaceholder}
        minRows={2}
        className="rounded-3xl border border-line bg-surface px-4 py-3"
      />

      <div className="mt-6">
        <EstimateCard
          label={messages.fitness.estimateLabel}
          estimate={estimate}
          emptyText={messages.fitness.estimateEmpty}
          privacyText={messages.fitness.estimatePrivacy}
          buttonLabel={messages.fitness.estimateButton}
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

      <ImageUploader recordDate={recordDate} entryType="fitness" initialItems={initialMedia} />

    </div>
  );
}

"use client";

import { parseISO } from "date-fns";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Minus, PencilLine, Plus, Trash2 } from "lucide-react";

import { PeriodRangePicker } from "@/components/period-range-picker";
import { useLanguage } from "@/components/providers/language-provider";
import { ErrorNote, IconButton, SaveIndicator, SectionLabel, Sheet, buttonStyles } from "@/components/ui";
import { diffInCalendarDays, isValidDateKey, todayKey } from "@/lib/date";
import { formatShortDate } from "@/lib/i18n";
import { safeFetch, sendJson } from "@/lib/safe-fetch";
import type { CycleSettings, PeriodLog } from "@/lib/types";
import { useAutosave } from "@/lib/use-autosave";
import { cn } from "@/lib/utils";
import { CYCLE_LENGTH_RANGE, PERIOD_LENGTH_RANGE } from "@/lib/validation";

const RANGES = { cycleLength: CYCLE_LENGTH_RANGE, periodLength: PERIOD_LENGTH_RANGE } as const;

function sortPeriodLogs(periodLogs: PeriodLog[]) {
  return [...periodLogs].sort((left, right) => right.startDate.localeCompare(left.startDate));
}

type Editor = { id: string | null; startDate: string; endDate: string };

/**
 * Cycle parameters (saved automatically while valid) and the period history.
 * Day-to-day period marking happens on the day view; this page is for
 * reviewing, correcting and back-filling whole ranges.
 */
export function CycleSettingsForm({
  initialSettings,
  initialPeriodLogs,
}: {
  initialSettings: CycleSettings;
  initialPeriodLogs: PeriodLog[];
}) {
  const router = useRouter();
  const { lang, messages } = useLanguage();
  const [settingsForm, setSettingsForm] = useState({
    cycleLength: initialSettings.cycleLength.toString(),
    periodLength: initialSettings.periodLength.toString(),
    lastPeriodStart: initialSettings.lastPeriodStart,
  });
  const [periodLogs, setPeriodLogs] = useState(sortPeriodLogs(initialPeriodLogs));
  const [showFallbackAnchor, setShowFallbackAnchor] = useState(initialPeriodLogs.length === 0);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [editorError, setEditorError] = useState("");
  const [historyError, setHistoryError] = useState("");
  const [isSavingRange, setIsSavingRange] = useState(false);
  const [, startRefresh] = useTransition();

  const cycleLength = Number(settingsForm.cycleLength);
  const periodLength = Number(settingsForm.periodLength);
  const inRange = (value: number, range: { min: number; max: number }) =>
    Number.isInteger(value) && value >= range.min && value <= range.max;
  const settingsError =
    !inRange(cycleLength, CYCLE_LENGTH_RANGE) || !inRange(periodLength, PERIOD_LENGTH_RANGE)
      ? messages.cycleSettings.rangeHint
          .replace("{cycleMin}", String(CYCLE_LENGTH_RANGE.min))
          .replace("{cycleMax}", String(CYCLE_LENGTH_RANGE.max))
          .replace("{periodMin}", String(PERIOD_LENGTH_RANGE.min))
          .replace("{periodMax}", String(PERIOD_LENGTH_RANGE.max))
      : periodLength >= cycleLength
        ? messages.cycleSettings.periodTooLong
        : !isValidDateKey(settingsForm.lastPeriodStart)
          ? messages.cycleSettings.error
          : "";

  const { status, retry } = useAutosave(
    "/api/cycle-settings",
    { cycleLength, periodLength, lastPeriodStart: settingsForm.lastPeriodStart },
    async (value, { keepalive }) => {
      const ok = await sendJson("/api/cycle-settings", "PUT", value, keepalive);

      if (ok && !keepalive) {
        startRefresh(() => router.refresh());
      }

      return ok;
    },
    { canSave: settingsError === "" },
  );

  function step(field: "cycleLength" | "periodLength", delta: number) {
    const range = RANGES[field];
    setSettingsForm((current) => {
      const value = Math.min(range.max, Math.max(range.min, (Number(current[field]) || 0) + delta));
      return { ...current, [field]: String(value) };
    });
  }

  function openEditor(log: PeriodLog | null) {
    const today = todayKey();
    setEditorError("");
    setEditor(log ? { id: log.id, startDate: log.startDate, endDate: log.endDate } : { id: null, startDate: today, endDate: today });
  }

  async function saveRange() {
    if (!editor) {
      return;
    }

    setEditorError("");
    setIsSavingRange(true);
    const response = await safeFetch(editor.id ? `/api/period-logs/${editor.id}` : "/api/period-logs", {
      method: editor.id ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ startDate: editor.startDate, endDate: editor.endDate }),
    });
    setIsSavingRange(false);

    if (!response.ok) {
      setEditorError(
        response.status === 503
          ? messages.common.networkError
          : response.status === 409
            ? messages.day.periodTooLong
            : editor.id
            ? messages.cycleSettings.updateError
            : messages.cycleSettings.addError,
      );
      return;
    }

    // Saving may merge ranges that touch or overlap, so reload the whole list.
    const listResponse = await safeFetch("/api/period-logs");
    const list = listResponse.ok ? ((await listResponse.json()) as { periodLogs: PeriodLog[] }).periodLogs : null;

    if (list) {
      setPeriodLogs(sortPeriodLogs(list));
    }

    setShowFallbackAnchor(false);
    setEditor(null);
    startRefresh(() => router.refresh());
  }

  async function deleteRange(log: PeriodLog) {
    const label = `${formatShortDate(parseISO(log.startDate), lang)} – ${formatShortDate(parseISO(log.endDate), lang)}`;

    if (!window.confirm(messages.cycleSettings.deleteConfirm.replace("{range}", label))) {
      return;
    }

    setHistoryError("");
    const response = await safeFetch(`/api/period-logs/${log.id}`, { method: "DELETE" });

    if (!response.ok) {
      setHistoryError(response.status === 503 ? messages.common.networkError : messages.cycleSettings.deleteError);
      return;
    }

    const next = periodLogs.filter((item) => item.id !== log.id);
    setPeriodLogs(next);

    if (next.length === 0) {
      setShowFallbackAnchor(true);
    }

    startRefresh(() => router.refresh());
  }

  const settingFields = [
    { key: "cycleLength", label: messages.cycleSettings.cycleLength },
    { key: "periodLength", label: messages.cycleSettings.periodLength },
  ] as const;
  const hasPeriodHistory = periodLogs.length > 0;

  return (
    <div>
      <SectionLabel aside={<SaveIndicator status={status} labels={messages.autosave} onRetry={retry} />}>
        {messages.cycleSettings.paramsSection}
      </SectionLabel>
      <div className="rounded-3xl border border-line bg-surface">
        {settingFields.map((field, index) => (
          <div key={field.key} className={cn("flex items-center gap-3 px-4 py-3", index > 0 && "border-t border-line")}>
            <span className="flex-1 text-[15px]">{field.label}</span>
            <IconButton label={`${field.label} -1`} onClick={() => step(field.key, -1)} className="bg-surface-2 text-ink">
              <Minus className="h-4 w-4" />
            </IconButton>
            <label className="flex w-[72px] items-center justify-center gap-0.5">
              <input
                value={settingsForm[field.key]}
                onChange={(event) => setSettingsForm((current) => ({ ...current, [field.key]: event.target.value }))}
                className="h-10 w-12 bg-transparent text-center font-numeral text-[28px] leading-none tabular-nums"
                type="number"
                inputMode="numeric"
                min={RANGES[field.key].min}
                max={RANGES[field.key].max}
                aria-label={field.label}
              />
              <span className="text-xs text-ink-2">{messages.cycleSettings.dayUnit}</span>
            </label>
            <IconButton label={`${field.label} +1`} onClick={() => step(field.key, 1)} className="bg-surface-2 text-ink">
              <Plus className="h-4 w-4" />
            </IconButton>
          </div>
        ))}

        {hasPeriodHistory ? (
          <div className="border-t border-line px-4 py-3">
            <p className="text-xs leading-5 text-ink-2">{messages.cycleSettings.fallbackInactiveHint}</p>
            <button
              type="button"
              onClick={() => setShowFallbackAnchor((current) => !current)}
              className="-ml-1 mt-1 inline-flex h-10 items-center px-1 text-sm font-medium text-accent"
            >
              {showFallbackAnchor ? messages.cycleSettings.fallbackHide : messages.cycleSettings.fallbackShow}
            </button>
          </div>
        ) : null}

        {!hasPeriodHistory || showFallbackAnchor ? (
          <label className="block border-t border-line px-4 py-3">
            <span className="flex items-center gap-3">
              <span className="flex-1 text-[15px]">{messages.cycleSettings.lastPeriodStart}</span>
              <input
                value={settingsForm.lastPeriodStart}
                onChange={(event) => setSettingsForm((current) => ({ ...current, lastPeriodStart: event.target.value }))}
                className="h-10 min-w-0 bg-transparent text-right text-base"
                type="date"
              />
            </span>
            <span className="mt-1 block text-xs leading-5 text-ink-2">{messages.cycleSettings.anchorHint}</span>
          </label>
        ) : null}
      </div>
      {settingsError ? (
        <div className="mt-3">
          <ErrorNote>{settingsError}</ErrorNote>
        </div>
      ) : null}

      <SectionLabel
        aside={
          <button type="button" onClick={() => openEditor(null)} className={cn(buttonStyles.soft, "-my-2 px-3")}>
            <Plus className="h-4 w-4" />
            {messages.cycleSettings.backfill}
          </button>
        }
      >
        {messages.cycleSettings.historyTitle}
      </SectionLabel>
      <p className="-mt-1 mb-3 px-1 text-xs leading-5 text-ink-2">{messages.cycleSettings.historyHowTo}</p>

      {historyError ? (
        <div className="mb-3">
          <ErrorNote>{historyError}</ErrorNote>
        </div>
      ) : null}

      <div className="rounded-3xl border border-line bg-surface">
        {periodLogs.length === 0 ? (
          <p className="px-4 py-4 text-sm leading-6 text-ink-2">{messages.cycleSettings.emptyHistory}</p>
        ) : (
          periodLogs.map((log, index) => (
            <div key={log.id} className={cn("flex items-center gap-3 py-2 pl-4 pr-2", index > 0 && "border-t border-line")}>
              <span className="h-8 w-1 rounded-full bg-period" />
              <div className="min-w-0 flex-1">
                <p className="text-[15px] tabular-nums">
                  {formatShortDate(parseISO(log.startDate), lang)} – {formatShortDate(parseISO(log.endDate), lang)}
                </p>
                <p className="text-xs text-ink-2">
                  {messages.cycleSettings.lastedDays.replace("{days}", String(diffInCalendarDays(log.endDate, log.startDate) + 1))}
                </p>
              </div>
              <IconButton label={messages.cycleSettings.editRecord} onClick={() => openEditor(log)}>
                <PencilLine className="h-4 w-4" />
              </IconButton>
              <IconButton label={messages.cycleSettings.deleteRecord} onClick={() => deleteRange(log)} className="text-ink-3">
                <Trash2 className="h-4 w-4" />
              </IconButton>
            </div>
          ))
        )}
      </div>

      <Sheet
        open={editor !== null}
        onClose={() => setEditor(null)}
        title={editor?.id ? messages.cycleSettings.editRecord : messages.cycleSettings.backfill}
        closeLabel={messages.export.cancel}
      >
        {editor ? (
          <div className="space-y-4">
            <PeriodRangePicker
              key={editor.id ?? "new"}
              value={{ startDate: editor.startDate, endDate: editor.endDate }}
              onChange={(range) => setEditor((current) => (current ? { ...current, ...range } : current))}
            />
            {editorError ? <ErrorNote>{editorError}</ErrorNote> : null}
            <button type="button" onClick={saveRange} disabled={isSavingRange} className={cn(buttonStyles.primary, "w-full")}>
              {isSavingRange
                ? messages.common.saving
                : editor.id
                  ? messages.cycleSettings.updateRecord
                  : messages.cycleSettings.addRecord}
            </button>
          </div>
        ) : null}
      </Sheet>
    </div>
  );
}

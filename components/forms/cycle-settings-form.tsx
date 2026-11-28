"use client";

import { formatDistanceToNowStrict, parseISO } from "date-fns";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { PencilLine, Trash2 } from "lucide-react";

import { PeriodRangePicker } from "@/components/period-range-picker";
import { useLanguage } from "@/components/providers/language-provider";
import { formatShortDate, getDateLocale } from "@/lib/i18n";
import type { CycleSettings, PeriodLog } from "@/lib/types";
import { todayKey } from "@/lib/date";

function getTodayDateKey() {
  return todayKey();
}

function createHistoryDraft() {
  const today = getTodayDateKey();

  return {
    startDate: today,
    endDate: today,
  };
}

function sortPeriodLogs(periodLogs: PeriodLog[]) {
  return [...periodLogs].sort((left, right) => right.startDate.localeCompare(left.startDate));
}

export function CycleSettingsForm({
  initialSettings,
  initialPeriodLogs,
  returnPath = "/calendar",
}: {
  initialSettings: CycleSettings;
  initialPeriodLogs: PeriodLog[];
  returnPath?: string;
}) {
  const router = useRouter();
  const { lang, messages } = useLanguage();
  const [settingsForm, setSettingsForm] = useState({
    cycleLength: initialSettings.cycleLength.toString(),
    periodLength: initialSettings.periodLength.toString(),
    lastPeriodStart: initialSettings.lastPeriodStart,
  });
  const [periodLogs, setPeriodLogs] = useState(sortPeriodLogs(initialPeriodLogs));
  const [editingLogId, setEditingLogId] = useState<string | null>(null);
  const [historyForm, setHistoryForm] = useState(createHistoryDraft);
  const [showFallbackAnchor, setShowFallbackAnchor] = useState(initialPeriodLogs.length === 0);
  const [settingsError, setSettingsError] = useState("");
  const [historyError, setHistoryError] = useState("");
  const [isSavingSettings, startSavingSettings] = useTransition();
  const [isSavingHistory, startSavingHistory] = useTransition();

  function resetHistoryForm() {
    setEditingLogId(null);
    setHistoryForm(createHistoryDraft());
  }

  async function handleSaveSettings(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSettingsError("");

    const response = await fetch("/api/cycle-settings", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        cycleLength: Number(settingsForm.cycleLength),
        periodLength: Number(settingsForm.periodLength),
        lastPeriodStart: settingsForm.lastPeriodStart,
      }),
    });

    if (!response.ok) {
      setSettingsError(messages.cycleSettings.error);
      return;
    }

    startSavingSettings(() => {
      router.push(returnPath);
      router.refresh();
    });
  }

  async function handleSaveRecord(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setHistoryError("");
    const isEditing = Boolean(editingLogId);
    const response = await fetch(editingLogId ? `/api/period-logs/${editingLogId}` : "/api/period-logs", {
      method: editingLogId ? "PUT" : "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(historyForm),
    });

    if (!response.ok) {
      setHistoryError(
        isEditing ? messages.cycleSettings.updateError : messages.cycleSettings.addError,
      );
      return;
    }

    const payload = (await response.json()) as { periodLog: PeriodLog };

    if (isEditing) {
      setPeriodLogs((current) =>
        sortPeriodLogs(current.map((item) => (item.id === payload.periodLog.id ? payload.periodLog : item))),
      );
    } else {
      setPeriodLogs((current) => sortPeriodLogs([payload.periodLog, ...current]));
    }

    resetHistoryForm();
    setShowFallbackAnchor(false);

    startSavingHistory(() => {
      router.refresh();
    });
  }

  async function handleDeleteRecord(id: string) {
    setHistoryError("");

    const response = await fetch(`/api/period-logs/${id}`, {
      method: "DELETE",
    });

    if (!response.ok) {
      setHistoryError(messages.cycleSettings.deleteError);
      return;
    }

    setPeriodLogs((current) => {
      const nextLogs = current.filter((item) => item.id !== id);

      if (nextLogs.length === 0) {
        setShowFallbackAnchor(true);
      }

      return nextLogs;
    });

    if (editingLogId === id) {
      resetHistoryForm();
    }

    startSavingHistory(() => {
      router.refresh();
    });
  }

  function startEditing(log: PeriodLog) {
    setEditingLogId(log.id);
    setHistoryForm({
      startDate: log.startDate,
      endDate: log.endDate,
    });
    setHistoryError("");
  }

  const isEditing = Boolean(editingLogId);
  const hasPeriodHistory = periodLogs.length > 0;
  const settingFields = [
    { key: "cycleLength", label: messages.cycleSettings.cycleLength, type: "number" },
    { key: "periodLength", label: messages.cycleSettings.periodLength, type: "number" },
  ] as const;

  return (
    <div className="space-y-4">
      <form onSubmit={handleSaveSettings} className="space-y-4">
        {settingFields.map((field) => (
          <div key={field.key} className="app-card rounded-[24px] p-4">
            <label className="mb-2 block text-sm font-medium text-[var(--app-text)]">{field.label}</label>
            <div className="relative">
              <input
                value={settingsForm[field.key]}
                onChange={(event) =>
                  setSettingsForm((current) => ({ ...current, [field.key]: event.target.value }))
                }
                className="input-surface w-full rounded-2xl px-4 py-3 pr-16"
                type={field.type}
                min={1}
                required
              />
              <span className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-sm text-[var(--app-muted)]">
                {messages.cycleSettings.dayUnit}
              </span>
            </div>
          </div>
        ))}

        {hasPeriodHistory ? (
          <div className="app-card rounded-[24px] p-4">
            <p className="text-sm leading-6 text-[var(--app-muted)]">
              {messages.cycleSettings.fallbackInactiveHint}
            </p>
            <button
              type="button"
              onClick={() => setShowFallbackAnchor((current) => !current)}
              className="mt-3 text-sm font-medium text-[var(--app-primary-deep)]"
            >
              {showFallbackAnchor
                ? messages.cycleSettings.fallbackHide
                : messages.cycleSettings.fallbackShow}
            </button>
          </div>
        ) : null}

        {(!hasPeriodHistory || showFallbackAnchor) ? (
          <div className="app-card rounded-[24px] p-4">
            <label className="mb-2 block text-sm font-medium text-[var(--app-text)]">
              {messages.cycleSettings.lastPeriodStart}
            </label>
            <input
              value={settingsForm.lastPeriodStart}
              onChange={(event) =>
                setSettingsForm((current) => ({ ...current, lastPeriodStart: event.target.value }))
              }
              className="input-surface w-full rounded-2xl px-4 py-3"
              type="date"
              required
            />
            <p className="mt-3 text-xs leading-6 text-[var(--app-muted)]">
              {messages.cycleSettings.anchorHint}
            </p>
          </div>
        ) : null}

        {settingsError ? (
          <p className="rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-500">{settingsError}</p>
        ) : null}

        <button
          type="submit"
          disabled={isSavingSettings}
          className="soft-ring w-full rounded-2xl bg-[var(--app-primary)] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[var(--app-primary-deep)] disabled:opacity-70"
        >
          {isSavingSettings ? messages.cycleSettings.saving : messages.cycleSettings.save}
        </button>
      </form>

      <section className="app-card rounded-[28px] p-5">
        <p className="text-sm font-semibold text-[var(--app-text)]">{messages.cycleSettings.historyTitle}</p>
        <p className="mt-2 text-sm leading-6 text-[var(--app-muted)]">
          {messages.cycleSettings.historyDescription}
        </p>

        <form onSubmit={handleSaveRecord} className="mt-4 grid gap-3">
          <PeriodRangePicker value={historyForm} onChange={setHistoryForm} />

          <button
            type="submit"
            disabled={isSavingHistory}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--app-primary)]/35 bg-[var(--app-primary)]/8 px-4 py-3 text-sm font-medium text-[var(--app-primary-deep)] transition hover:bg-[var(--app-primary)]/14 disabled:opacity-70"
          >
            <PencilLine className="h-4 w-4" />
            {isSavingHistory
              ? isEditing
                ? messages.cycleSettings.editingRecord
                : messages.cycleSettings.addingRecord
              : isEditing
                ? messages.cycleSettings.updateRecord
                : messages.cycleSettings.addRecord}
          </button>

          {isEditing ? (
            <button
              type="button"
              onClick={resetHistoryForm}
              className="rounded-2xl border border-[var(--app-line)] bg-white px-4 py-3 text-sm font-medium text-[var(--app-text)] transition hover:bg-[var(--app-primary)]/8"
            >
              {messages.cycleSettings.cancelEdit}
            </button>
          ) : null}
        </form>

        {historyError ? (
          <p className="mt-4 rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-500">{historyError}</p>
        ) : null}

        <div className="mt-4 space-y-3">
          {periodLogs.length === 0 ? (
            <div className="rounded-[22px] bg-white/70 px-4 py-4 text-sm leading-6 text-[var(--app-muted)] ring-1 ring-[var(--app-line)]">
              {messages.cycleSettings.emptyHistory}
            </div>
          ) : (
            periodLogs.map((log) => (
              <div
                key={log.id}
                className="flex items-center justify-between gap-3 rounded-[22px] bg-white/78 px-4 py-4 ring-1 ring-[var(--app-line)]"
              >
                <div>
                  <p className="text-sm font-medium text-[var(--app-text)]">
                    {formatShortDate(parseISO(log.startDate), lang)} - {formatShortDate(parseISO(log.endDate), lang)}
                  </p>
                  <p className="mt-1 text-xs text-[var(--app-muted)]">
                    {formatDistanceToNowStrict(parseISO(log.createdAt), {
                      addSuffix: true,
                      locale: getDateLocale(lang),
                    })}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => startEditing(log)}
                    className="rounded-full p-2 text-[var(--app-primary-deep)] transition hover:bg-[var(--app-primary)]/10"
                    aria-label={messages.cycleSettings.editRecord}
                  >
                    <PencilLine className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteRecord(log.id)}
                    className="rounded-full p-2 text-[var(--app-muted)] transition hover:bg-rose-50 hover:text-rose-500"
                    aria-label={messages.cycleSettings.deleteRecord}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}

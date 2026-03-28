"use client";

import { format } from "date-fns";
import { Download, X } from "lucide-react";
import { useState } from "react";

import { useLanguage } from "@/components/providers/language-provider";
import { cn } from "@/lib/utils";

export function ExportPanel({ onClose }: { onClose: () => void }) {
  const { messages } = useLanguage();
  const today = format(new Date(), "yyyy-MM-dd");

  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [diary, setDiary] = useState(true);
  const [diet, setDiet] = useState(true);
  const [fitness, setFitness] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function handleExport() {
    setError("");
    setPending(true);

    try {
      const response = await fetch("/api/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ from, to, diary, diet, fitness }),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => null);
        setError(data?.message || messages.export.error);
        return;
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `sprout-life-${from}-to-${to}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      onClose();
    } catch {
      setError(messages.export.error);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="app-card rounded-[24px] p-4">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold text-[var(--app-text)]">{messages.export.title}</h2>
        <button
          type="button"
          onClick={onClose}
          className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--app-muted)] transition hover:bg-[var(--app-line)]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-4 space-y-4">
        <div>
          <p className="mb-2 text-xs font-medium uppercase tracking-[0.15em] text-[var(--app-muted)]">
            {messages.export.dateRange}
          </p>
          <div className="grid grid-cols-1 gap-2">
            <label className="block">
              <span className="text-xs text-[var(--app-muted)]">{messages.export.from}</span>
              <input
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                className="input-surface mt-1 block w-full rounded-2xl px-3 py-2 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs text-[var(--app-muted)]">{messages.export.to}</span>
              <input
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className="input-surface mt-1 block w-full rounded-2xl px-3 py-2 text-sm"
              />
            </label>
          </div>
        </div>

        <div>
          <p className="mb-2 text-xs font-medium uppercase tracking-[0.15em] text-[var(--app-muted)]">
            {messages.export.content}
          </p>
          <div className="flex flex-wrap gap-2">
            {([
              ["diary", diary, setDiary, messages.export.diary],
              ["diet", diet, setDiet, messages.export.diet],
              ["fitness", fitness, setFitness, messages.export.fitness],
            ] as const).map(([key, checked, setter, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setter(!checked)}
                className={cn(
                  "rounded-full px-3 py-1.5 text-xs font-medium transition",
                  checked
                    ? "bg-[var(--app-primary)] text-white"
                    : "bg-[var(--app-line)] text-[var(--app-muted)]",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {error ? <p className="text-xs text-rose-500">{error}</p> : null}

        <button
          type="button"
          onClick={handleExport}
          disabled={pending || (!diary && !diet && !fitness)}
          className="flex w-full items-center justify-center gap-2 rounded-full bg-[var(--app-primary)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[var(--app-primary-deep)] disabled:opacity-60"
        >
          <Download className="h-4 w-4" />
          {pending ? messages.export.downloading : messages.export.download}
        </button>
      </div>
    </div>
  );
}

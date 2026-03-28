"use client";

import { Download } from "lucide-react";
import { useRef, useState } from "react";

import { useLanguage } from "@/components/providers/language-provider";
import { cn } from "@/lib/utils";

export function ExportDayButton({ date }: { date: string }) {
  const { messages } = useLanguage();
  const [open, setOpen] = useState(false);
  const [diary, setDiary] = useState(true);
  const [diet, setDiet] = useState(true);
  const [fitness, setFitness] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const panelRef = useRef<HTMLDivElement>(null);

  async function handleExport() {
    setError("");
    setPending(true);

    try {
      const response = await fetch("/api/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ from: date, to: date, diary, diet, fitness }),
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
      a.download = `sprout-life-${date}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setOpen(false);
    } catch {
      setError(messages.export.error);
    } finally {
      setPending(false);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-9 w-9 items-center justify-center rounded-full bg-white/80 text-[var(--app-text)] shadow-sm ring-1 ring-[var(--app-line)] transition hover:bg-white"
        aria-label={messages.export.button}
      >
        <Download className="h-4 w-4" />
      </button>
    );
  }

  return (
    <div ref={panelRef} className="relative">
      <div className="absolute right-0 top-0 z-10 w-56 rounded-2xl bg-white p-4 shadow-lg ring-1 ring-[var(--app-line)]">
        <p className="mb-3 text-sm font-semibold text-[var(--app-text)]">{messages.export.title}</p>

        <div className="mb-3 flex flex-wrap gap-2">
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

        {error ? <p className="mb-2 text-xs text-rose-500">{error}</p> : null}

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="flex-1 rounded-full bg-[var(--app-line)] px-3 py-2 text-xs font-medium text-[var(--app-muted)] transition hover:bg-gray-200"
          >
            {messages.export.cancel}
          </button>
          <button
            type="button"
            onClick={handleExport}
            disabled={pending || (!diary && !diet && !fitness)}
            className="flex flex-1 items-center justify-center gap-1 rounded-full bg-[var(--app-primary)] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[var(--app-primary-deep)] disabled:opacity-60"
          >
            <Download className="h-3 w-3" />
            {pending ? messages.export.downloading : messages.export.button}
          </button>
        </div>
      </div>
    </div>
  );
}

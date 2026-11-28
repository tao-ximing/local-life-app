"use client";

import { Download } from "lucide-react";
import { useState } from "react";

import { useLanguage } from "@/components/providers/language-provider";
import { ErrorNote, Sheet, buttonStyles, inputStyles } from "@/components/ui";
import { todayKey } from "@/lib/date";
import { safeFetch } from "@/lib/safe-fetch";
import { cn } from "@/lib/utils";

/** Export form. With `fixedDate` it exports that one day; otherwise a date range. */
function ExportForm({ fixedDate, onDone }: { fixedDate?: string; onDone: () => void }) {
  const { messages } = useLanguage();
  const today = todayKey();
  const [from, setFrom] = useState(fixedDate ?? today);
  const [to, setTo] = useState(fixedDate ?? today);
  const [kinds, setKinds] = useState({ diary: true, diet: true, fitness: true });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function handleExport() {
    setError("");

    if (from > to) {
      setError(messages.export.rangeError);
      return;
    }

    setPending(true);

    try {
      const response = await safeFetch("/api/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ from, to, ...kinds }),
      });

      if (!response.ok) {
        setError(messages.export.error);
        return;
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = from === to ? `sprout-life-${from}.json` : `sprout-life-${from}-to-${to}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      onDone();
    } catch {
      setError(messages.export.error);
    } finally {
      setPending(false);
    }
  }

  const options = [
    ["diary", messages.export.diary],
    ["diet", messages.export.diet],
    ["fitness", messages.export.fitness],
  ] as const;

  return (
    <div className="space-y-5">
      {fixedDate ? null : (
        <div className="grid grid-cols-2 gap-3 [&>label]:min-w-0">
          <label className="block">
            <span className="mb-1.5 block text-xs text-ink-2">{messages.export.from}</span>
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={inputStyles} />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs text-ink-2">{messages.export.to}</span>
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={inputStyles} />
          </label>
        </div>
      )}

      <div>
        <p className="mb-2 text-xs text-ink-2">{messages.export.content}</p>
        <div className="flex gap-2">
          {options.map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={kinds[key]}
              onClick={() => setKinds((current) => ({ ...current, [key]: !current[key] }))}
              className={cn(
                "h-10 flex-1 rounded-full border text-sm font-medium transition",
                kinds[key] ? "border-ink bg-ink text-paper" : "border-line text-ink-2",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {error ? <ErrorNote>{error}</ErrorNote> : null}

      <button
        type="button"
        onClick={handleExport}
        disabled={pending || (!kinds.diary && !kinds.diet && !kinds.fitness)}
        className={cn(buttonStyles.primary, "w-full")}
      >
        <Download className="h-4 w-4" />
        {pending ? messages.export.downloading : messages.export.download}
      </button>
    </div>
  );
}

export function ExportDayButton({ date }: { date: string }) {
  const { messages } = useLanguage();
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={buttonStyles.ghost}>
        <Download className="h-4 w-4" />
        {messages.export.dayTitle}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={messages.export.dayTitle} closeLabel={messages.export.cancel}>
        <ExportForm fixedDate={date} onDone={() => setOpen(false)} />
      </Sheet>
    </>
  );
}

/** `children` is the content of the opener button (a list row on the Mine page). */
export function ExportRangeSheet({ className, children }: { className?: string; children: React.ReactNode }) {
  const { messages } = useLanguage();
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className}>
        {children}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={messages.export.title} closeLabel={messages.export.cancel}>
        <ExportForm onDone={() => setOpen(false)} />
      </Sheet>
    </>
  );
}

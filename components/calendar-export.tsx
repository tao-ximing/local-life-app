"use client";

import { Download } from "lucide-react";
import { useState } from "react";

import { ExportPanel } from "@/components/export-panel";
import { useLanguage } from "@/components/providers/language-provider";

export function CalendarExport() {
  const { messages } = useLanguage();
  const [open, setOpen] = useState(false);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex h-9 w-9 items-center justify-center rounded-full bg-white/80 text-[var(--app-text)] shadow-sm ring-1 ring-[var(--app-line)] transition hover:bg-white"
        aria-label={messages.export.button}
      >
        <Download className="h-4 w-4" />
      </button>

      {open ? (
        <div className="absolute right-0 top-full z-20 mt-2 w-[min(17.5rem,calc(100vw-5rem))] sm:w-80">
          <ExportPanel onClose={() => setOpen(false)} />
        </div>
      ) : null}
    </div>
  );
}

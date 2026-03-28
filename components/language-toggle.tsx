"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { useLanguage } from "@/components/providers/language-provider";
import type { Language } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const options: Language[] = ["zh", "en"];

export function LanguageToggle() {
  const router = useRouter();
  const { lang, messages } = useLanguage();
  const [isPending, startTransition] = useTransition();

  async function switchLanguage(nextLanguage: Language) {
    if (nextLanguage === lang) {
      return;
    }

    await fetch("/api/preferences/language", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ lang: nextLanguage }),
    });

    startTransition(() => {
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-[var(--app-muted)]">
        {messages.language.toggleLabel}
      </span>
      <div className="inline-flex rounded-full border border-[var(--app-line)] bg-white/85 p-0.5 shadow-sm">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => switchLanguage(option)}
            disabled={isPending}
            aria-pressed={lang === option}
            className={cn(
              "rounded-full px-2.5 py-1 text-[11px] font-semibold transition",
              lang === option
                ? "bg-[var(--app-primary)] text-white"
                : "text-[var(--app-muted)] hover:bg-[var(--app-primary)]/10",
              isPending && "opacity-70",
            )}
          >
            {messages.language[option]}
          </button>
        ))}
      </div>
    </div>
  );
}

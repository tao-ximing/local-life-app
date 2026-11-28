"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import { useLanguage } from "@/components/providers/language-provider";
import type { Language } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { safeFetch } from "@/lib/safe-fetch";

const options: Language[] = ["zh", "en"];

export function LanguageToggle() {
  const router = useRouter();
  const { lang, messages } = useLanguage();
  const [isPending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);
  const errorRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (failed) {
      errorRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [failed]);

  async function switchLanguage(nextLanguage: Language) {
    if (nextLanguage === lang) {
      return;
    }

    const response = await safeFetch("/api/preferences/language", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ lang: nextLanguage }),
    });

    if (!response.ok) {
      setFailed(true);
      return;
    }

    setFailed(false);

    startTransition(() => {
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="inline-flex rounded-full bg-surface-2 p-0.5">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => switchLanguage(option)}
            disabled={isPending}
            aria-pressed={lang === option}
            className={cn(
              "h-10 min-w-12 rounded-full px-3.5 text-xs font-semibold transition",
              lang === option ? "bg-surface text-ink shadow-sm" : "text-ink-2",
              isPending && "opacity-60",
            )}
          >
            {messages.language[option]}
          </button>
        ))}
      </div>
      {failed ? (
        <p ref={errorRef} role="alert" className="scroll-mb-28 text-xs text-danger">
          {messages.common.networkError}
        </p>
      ) : null}
    </div>
  );
}

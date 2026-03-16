"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { useLanguage } from "@/components/providers/language-provider";

export function LogoutButton() {
  const router = useRouter();
  const { messages } = useLanguage();
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  async function handleLogout() {
    setError("");

    const response = await fetch("/api/logout", { method: "POST" });

    if (!response.ok) {
      setError(messages.mine.logoutError);
      return;
    }

    startTransition(() => {
      router.replace("/login");
      router.refresh();
    });
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={handleLogout}
        disabled={isPending}
        className="w-full rounded-2xl border border-[var(--app-line)] bg-white px-4 py-3 text-sm font-medium text-[var(--app-text)] transition hover:bg-[var(--app-primary)]/8 disabled:opacity-60"
      >
        {isPending ? messages.mine.loggingOut : messages.mine.logout}
      </button>
      {error ? <p className="text-center text-xs text-rose-500">{error}</p> : null}
    </div>
  );
}

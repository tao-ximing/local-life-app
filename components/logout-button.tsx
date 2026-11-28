"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { useLanguage } from "@/components/providers/language-provider";
import { safeFetch } from "@/lib/safe-fetch";

export function LogoutButton() {
  const router = useRouter();
  const { messages } = useLanguage();
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  async function handleLogout() {
    setError("");

    const response = await safeFetch("/api/logout", { method: "POST" });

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
        className="h-12 w-full rounded-3xl border border-line bg-surface text-[15px] font-medium text-danger transition active:scale-[0.99] disabled:opacity-60"
      >
        {isPending ? messages.mine.loggingOut : messages.mine.logout}
      </button>
      {error ? <p className="text-center text-xs text-danger">{error}</p> : null}
    </div>
  );
}

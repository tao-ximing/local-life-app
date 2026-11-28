"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { useLanguage } from "@/components/providers/language-provider";
import { safeNextPath } from "@/lib/utils";

export function LoginForm({ nextPath }: { nextPath?: string }) {
  const router = useRouter();
  const { messages } = useLanguage();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const response = await fetch("/api/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ username, password }),
    });

    if (!response.ok) {
      setError(messages.login.error);
      return;
    }

    startTransition(() => {
      router.replace(safeNextPath(nextPath));
      router.refresh();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="mb-2 block text-sm font-medium text-[var(--app-text)]">
          {messages.login.usernameLabel}
        </label>
        <input
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          className="input-surface w-full rounded-2xl px-4 py-3 text-[var(--app-text)]"
          autoComplete="username"
          placeholder={messages.login.usernamePlaceholder}
          required
        />
      </div>

      <div>
        <label className="mb-2 block text-sm font-medium text-[var(--app-text)]">
          {messages.login.passwordLabel}
        </label>
        <input
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="input-surface w-full rounded-2xl px-4 py-3 text-[var(--app-text)]"
          autoComplete="current-password"
          placeholder={messages.login.passwordPlaceholder}
          type="password"
          required
        />
      </div>

      {error ? <p className="rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-500">{error}</p> : null}

      <button
        type="submit"
        disabled={isPending}
        className="soft-ring w-full rounded-2xl bg-[var(--app-primary)] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[var(--app-primary-deep)] disabled:opacity-70"
      >
        {isPending ? messages.login.submitting : messages.login.submit}
      </button>
    </form>
  );
}

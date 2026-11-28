"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { useLanguage } from "@/components/providers/language-provider";
import { ErrorNote, buttonStyles, inputStyles } from "@/components/ui";
import { cn, safeNextPath } from "@/lib/utils";
import { safeFetch } from "@/lib/safe-fetch";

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

    const response = await safeFetch("/api/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ username, password }),
    });

    if (!response.ok) {
      setError(response.status === 503 ? messages.common.networkError : messages.login.error);
      return;
    }

    startTransition(() => {
      router.replace(safeNextPath(nextPath));
      router.refresh();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <input
        value={username}
        onChange={(event) => setUsername(event.target.value)}
        className={inputStyles}
        autoComplete="username"
        aria-label={messages.login.usernameLabel}
        placeholder={messages.login.usernamePlaceholder}
        required
      />
      <input
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        className={inputStyles}
        autoComplete="current-password"
        aria-label={messages.login.passwordLabel}
        placeholder={messages.login.passwordPlaceholder}
        type="password"
        required
      />

      {error ? <ErrorNote>{error}</ErrorNote> : null}

      <button type="submit" disabled={isPending} className={cn(buttonStyles.primary, "w-full")}>
        {isPending ? messages.login.submitting : messages.login.submit}
      </button>
    </form>
  );
}

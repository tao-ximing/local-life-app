"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { useLanguage } from "@/components/providers/language-provider";
import type { Profile } from "@/lib/types";
import { HEIGHT_RANGE, WEIGHT_RANGE } from "@/lib/validation";

export function ProfileForm({ initialProfile }: { initialProfile: Profile }) {
  const router = useRouter();
  const { messages } = useLanguage();
  const [form, setForm] = useState({
    nickname: initialProfile.nickname,
    birthday: initialProfile.birthday ?? "",
    heightCm: initialProfile.heightCm?.toString() ?? "",
    weightKg: initialProfile.weightKg?.toString() ?? "",
  });
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const response = await fetch("/api/profile", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        nickname: form.nickname,
        birthday: form.birthday || null,
        heightCm: form.heightCm ? Number(form.heightCm) : null,
        weightKg: form.weightKg ? Number(form.weightKg) : null,
      }),
    });

    if (!response.ok) {
      const payload = (await response.json().catch(() => null)) as { message?: string } | null;
      setError(payload?.message ? `${messages.profile.error} ${payload.message}` : messages.profile.error);
      return;
    }

    startTransition(() => {
      router.push("/mine");
      router.refresh();
    });
  }

  const fields = [
    {
      key: "nickname",
      label: messages.profile.nickname,
      type: "text",
      placeholder: messages.profile.nicknamePlaceholder,
    },
    { key: "birthday", label: messages.profile.birthday, type: "date", placeholder: "" },
    {
      key: "heightCm",
      label: messages.profile.height,
      type: "number",
      placeholder: messages.profile.heightPlaceholder,
      min: HEIGHT_RANGE.min,
      max: HEIGHT_RANGE.max,
      step: "1",
    },
    {
      key: "weightKg",
      label: messages.profile.weight,
      type: "number",
      placeholder: messages.profile.weightPlaceholder,
      min: WEIGHT_RANGE.min,
      max: WEIGHT_RANGE.max,
      step: "0.1",
    },
  ] as const;

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {fields.map((field) => (
        <div key={field.key} className="app-card rounded-[24px] p-4">
          <label className="mb-2 block text-sm font-medium text-[var(--app-text)]">{field.label}</label>
          <input
            value={form[field.key]}
            onChange={(event) => setForm((current) => ({ ...current, [field.key]: event.target.value }))}
            className="input-surface w-full rounded-2xl px-4 py-3"
            type={field.type}
            placeholder={field.placeholder}
            min={"min" in field ? field.min : undefined}
            max={"max" in field ? field.max : undefined}
            step={"step" in field ? field.step : undefined}
            required={field.key === "nickname"}
          />
        </div>
      ))}

      {error ? <p className="rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-500">{error}</p> : null}

      <button
        type="submit"
        disabled={isPending}
        className="soft-ring w-full rounded-2xl bg-[var(--app-primary)] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[var(--app-primary-deep)] disabled:opacity-70"
      >
        {isPending ? messages.profile.saving : messages.profile.save}
      </button>
    </form>
  );
}

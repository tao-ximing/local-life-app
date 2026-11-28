"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { useLanguage } from "@/components/providers/language-provider";
import { SaveIndicator, SectionLabel } from "@/components/ui";
import { isValidDateKey, todayKey } from "@/lib/date";
import { sendJson } from "@/lib/safe-fetch";
import type { Profile } from "@/lib/types";
import { useAutosave } from "@/lib/use-autosave";
import { calculateAge, cn } from "@/lib/utils";
import { HEIGHT_RANGE, NICKNAME_MAX, WEIGHT_RANGE } from "@/lib/validation";

type Field = "nickname" | "birthday" | "heightCm" | "weightKg";

/** Profile fields edited in place on the Mine page; saved automatically while valid. */
export function ProfileForm({ initialProfile }: { initialProfile: Profile }) {
  const router = useRouter();
  const [, startRefresh] = useTransition();
  const { messages } = useLanguage();
  const [form, setForm] = useState({
    nickname: initialProfile.nickname,
    birthday: initialProfile.birthday ?? "",
    heightCm: initialProfile.heightCm?.toString() ?? "",
    weightKg: initialProfile.weightKg?.toString() ?? "",
  });

  const height = form.heightCm ? Number(form.heightCm) : null;
  const weight = form.weightKg ? Number(form.weightKg) : null;
  const errors: Partial<Record<Field, string>> = {};

  if (!form.nickname.trim()) errors.nickname = messages.profile.nicknameRequired;
  else if (form.nickname.trim().length > NICKNAME_MAX) errors.nickname = messages.profile.nicknameTooLong;
  if (form.birthday && form.birthday > todayKey()) errors.birthday = messages.profile.birthdayFuture;
  else if (form.birthday && !isValidDateKey(form.birthday)) errors.birthday = messages.profile.birthdayInvalid;
  if (height !== null && (!Number.isInteger(height) || height < HEIGHT_RANGE.min || height > HEIGHT_RANGE.max)) {
    errors.heightCm = messages.profile.heightRange;
  }
  if (weight !== null && (Number.isNaN(weight) || weight < WEIGHT_RANGE.min || weight > WEIGHT_RANGE.max || Math.round(weight * 10) !== weight * 10)) {
    errors.weightKg = messages.profile.weightRange;
  }

  const valid = Object.keys(errors).length === 0;
  const { status, retry } = useAutosave(
    "/api/profile",
    { nickname: form.nickname.trim(), birthday: form.birthday || null, heightCm: height, weightKg: weight },
    async (value, { keepalive }) => {
      const ok = await sendJson("/api/profile", "PUT", value, keepalive);

      if (ok && !keepalive) {
        // The page header (name, initial) is server-rendered from the profile.
        startRefresh(() => router.refresh());
      }

      return ok;
    },
    { canSave: valid },
  );
  const age = calculateAge(form.birthday || null);

  const fields: Array<{
    key: Field;
    label: string;
    type: string;
    placeholder?: string;
    unit?: string;
    inputMode?: "decimal" | "numeric";
  }> = [
    { key: "nickname", label: messages.profile.nickname, type: "text", placeholder: messages.profile.nicknamePlaceholder },
    { key: "birthday", label: messages.profile.birthday, type: "date", unit: age !== null && !errors.birthday ? messages.profile.ageUnit.replace("{age}", String(age)) : undefined },
    { key: "heightCm", label: messages.profile.height, type: "number", placeholder: messages.profile.heightPlaceholder, unit: "cm", inputMode: "numeric" },
    { key: "weightKg", label: messages.profile.weight, type: "number", placeholder: messages.profile.weightPlaceholder, unit: "kg", inputMode: "decimal" },
  ];

  return (
    <section>
      <SectionLabel aside={<SaveIndicator status={status} labels={messages.autosave} onRetry={retry} />}>
        {messages.mine.profileSection}
      </SectionLabel>
      <div className="rounded-3xl border border-line bg-surface">
        {fields.map((field, index) => (
          <div key={field.key} className={cn("px-4", index > 0 && "border-t border-line")}>
            <label className="flex items-center gap-3">
              <span className="w-20 shrink-0 text-[15px] text-ink-2">{field.label}</span>
              <input
                value={form[field.key]}
                onChange={(event) => setForm((current) => ({ ...current, [field.key]: event.target.value }))}
                className="h-14 min-w-0 flex-1 bg-transparent text-right text-base tabular-nums"
                type={field.type}
                inputMode={field.inputMode}
                placeholder={field.placeholder}
                aria-invalid={Boolean(errors[field.key])}
                min={field.key === "birthday" ? "1900-01-01" : undefined}
                max={field.key === "birthday" ? todayKey() : undefined}
                step={field.key === "weightKg" ? "0.1" : undefined}
              />
              {field.unit ? <span className="shrink-0 text-sm text-ink-2">{field.unit}</span> : null}
            </label>
            {errors[field.key] ? (
              <p role="alert" className="-mt-2 pb-3 text-right text-xs text-danger">
                {errors[field.key]}
              </p>
            ) : null}
          </div>
        ))}
      </div>
      <p className="mt-2 px-1 text-xs leading-5 text-ink-2">{messages.profile.hint}</p>
    </section>
  );
}

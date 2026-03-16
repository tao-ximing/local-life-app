"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { ImageUploader } from "@/components/image-uploader";
import { useLanguage } from "@/components/providers/language-provider";
import type { DiaryEntry, EntryMediaItem } from "@/lib/types";

export function DiaryForm({
  recordDate,
  initialEntry,
  initialMedia,
}: {
  recordDate: string;
  initialEntry: DiaryEntry | null;
  initialMedia: EntryMediaItem[];
}) {
  const router = useRouter();
  const { messages } = useLanguage();
  const [title, setTitle] = useState(initialEntry?.title ?? "");
  const [content, setContent] = useState(initialEntry?.content ?? "");
  const [mood, setMood] = useState(initialEntry?.mood ?? "");
  const [tags, setTags] = useState((initialEntry?.tags ?? []).join(", "));
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const response = await fetch(`/api/diary/${recordDate}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        title,
        content,
        mood,
        tags: tags
          .split(",")
          .map((value) => value.trim())
          .filter(Boolean),
      }),
    });

    if (!response.ok) {
      setError(messages.diary.error);
      return;
    }

    startTransition(() => {
      router.push(`/daily-record/${recordDate}`);
      router.refresh();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="app-card rounded-[28px] p-5">
        <label className="mb-2 block text-sm font-medium text-[var(--app-muted)]">
          {messages.diary.titleLabel}
        </label>
        <input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder={messages.diary.titlePlaceholder}
          className="w-full border-none bg-transparent px-0 py-1 text-2xl font-semibold text-[var(--app-text)] placeholder:text-[var(--app-muted)]/45"
        />
        <textarea
          value={content}
          onChange={(event) => setContent(event.target.value)}
          placeholder={messages.diary.contentPlaceholder}
          className="mt-4 min-h-72 w-full resize-none border-none bg-transparent text-base leading-7 text-[var(--app-text)] placeholder:text-[var(--app-muted)]/45"
        />
      </div>

      <div className="app-card rounded-[28px] p-5">
        <label className="text-sm font-medium text-[var(--app-text)]">{messages.diary.moodLabel}</label>
        <input
          value={mood}
          onChange={(event) => setMood(event.target.value)}
          className="input-surface mt-2 w-full rounded-2xl px-4 py-3"
          placeholder={messages.diary.moodPlaceholder}
        />
        <label className="mt-5 block text-sm font-medium text-[var(--app-text)]">
          {messages.diary.tagsLabel}
        </label>
        <input
          value={tags}
          onChange={(event) => setTags(event.target.value)}
          className="input-surface mt-2 w-full rounded-2xl px-4 py-3"
          placeholder={messages.diary.tagsPlaceholder}
        />
      </div>

      <ImageUploader recordDate={recordDate} entryType="diary" initialItems={initialMedia} />

      {error ? <p className="rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-500">{error}</p> : null}

      <button
        type="submit"
        disabled={isPending}
        className="soft-ring w-full rounded-2xl bg-[var(--app-primary)] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[var(--app-primary-deep)] disabled:opacity-70"
      >
        {isPending ? messages.diary.saving : messages.diary.save}
      </button>
    </form>
  );
}

"use client";

import { X } from "lucide-react";
import { useState } from "react";

import { ImageUploader } from "@/components/image-uploader";
import { useLanguage } from "@/components/providers/language-provider";
import { AutoTextarea, SaveIndicator, SectionLabel, TopBar, inputStyles, type EditorHeader } from "@/components/ui";
import type { DiaryEntry, EntryMediaItem } from "@/lib/types";
import { cn } from "@/lib/utils";
import { sendJson } from "@/lib/safe-fetch";
import { useAutosave } from "@/lib/use-autosave";

export function DiaryForm({
  header,
  recordDate,
  initialEntry,
  initialMedia,
}: {
  header: EditorHeader;
  recordDate: string;
  initialEntry: DiaryEntry | null;
  initialMedia: EntryMediaItem[];
}) {
  const { messages } = useLanguage();
  const [title, setTitle] = useState(initialEntry?.title ?? "");
  const [content, setContent] = useState(initialEntry?.content ?? "");
  const [mood, setMood] = useState(initialEntry?.mood ?? "");
  const [tags, setTags] = useState<string[]>(initialEntry?.tags ?? []);
  const [tagDraft, setTagDraft] = useState("");

  // Tags still being typed count as entered.
  const entry = { title, content, mood, tags: tagDraft.split(/[,，、]/).reduce(withDraftTag, tags) };
  const { status, retry } = useAutosave(
    `/api/diary/${recordDate}`,
    entry,
    (value, { keepalive }) => sendJson(`/api/diary/${recordDate}`, "PUT", value, keepalive),
    {
      draft: true,
      onRestore: (saved) => {
        setTitle(saved.title);
        setContent(saved.content);
        setMood(saved.mood);
        setTags(saved.tags);
        setTagDraft("");
      },
    },
  );

  function commitTagDraft() {
    setTags((current) => tagDraft.split(/[,，、]/).reduce(withDraftTag, current));
    setTagDraft("");
  }

  return (
    <div>
      <TopBar
        {...header}
        actions={<SaveIndicator status={status} labels={messages.autosave} onRetry={retry} />}
      />
      <input
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        placeholder={messages.diary.titlePlaceholder}
        aria-label={messages.diary.titleLabel}
        className="mt-4 min-h-12 w-full bg-transparent py-1 font-serif text-[26px] font-bold leading-tight"
      />
      <AutoTextarea
        value={content}
        onChange={(event) => setContent(event.target.value)}
        placeholder={messages.diary.contentPlaceholder}
        minRows={9}
        className="mt-3 text-[16px] leading-8"
      />

      <SectionLabel>{messages.diary.moodLabel}</SectionLabel>
      <div className="flex flex-wrap gap-2">
        {messages.diary.moodPresets.map((preset) => (
          <button
            key={preset}
            type="button"
            aria-pressed={mood === preset}
            onClick={() => setMood(mood === preset ? "" : preset)}
            className={cn(
              "h-10 rounded-full border px-4 text-sm transition",
              mood === preset ? "border-ink bg-ink text-paper" : "border-line bg-surface text-ink-2",
            )}
          >
            {preset}
          </button>
        ))}
      </div>
      <input
        value={mood}
        onChange={(event) => setMood(event.target.value)}
        className={cn(inputStyles, "mt-2")}
        placeholder={messages.diary.moodPlaceholder}
      />

      <SectionLabel>{messages.diary.tagsLabel}</SectionLabel>
      <div className="flex min-h-12 flex-wrap items-center gap-2 rounded-2xl border border-line bg-surface px-3 py-2">
        {tags.map((tag) => (
          <span key={tag} className="flex h-10 max-w-full min-w-0 items-center rounded-full bg-surface-2 pl-3 text-sm">
            <span className="min-w-0 truncate">{tag}</span>
            <button
              type="button"
              onClick={() => setTags((current) => current.filter((value) => value !== tag))}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-2 hover:bg-line"
              aria-label={`${messages.common.delete} ${tag}`}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </span>
        ))}
        <input
          value={tagDraft}
          onChange={(event) => {
            const value = event.target.value;

            if (/[,，、]/.test(value)) {
              // Typed or pasted separators: everything before the last one becomes tags.
              const parts = value.split(/[,，、]/);
              const rest = parts.pop() ?? "";
              setTags((current) => parts.reduce(withDraftTag, current));
              setTagDraft(rest);
            } else {
              setTagDraft(value);
            }
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              commitTagDraft();
            } else if (event.key === "Backspace" && !tagDraft && tags.length > 0) {
              setTags((current) => current.slice(0, -1));
            }
          }}
          onBlur={commitTagDraft}
          className="h-10 min-w-24 flex-1 bg-transparent text-base"
          placeholder={tags.length === 0 ? messages.diary.tagsPlaceholder : messages.diary.tagsAddPlaceholder}
        />
      </div>

      <ImageUploader recordDate={recordDate} entryType="diary" initialItems={initialMedia} />


    </div>
  );
}

/** Adds the typed tag (separators stripped) unless it is empty or already present. */
function withDraftTag(tags: string[], draft: string) {
  const tag = draft.replace(/[,，、]/g, "").trim();
  return tag && !tags.includes(tag) ? [...tags, tag] : tags;
}

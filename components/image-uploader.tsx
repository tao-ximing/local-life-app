"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { ImagePlus, Trash2 } from "lucide-react";

import { useLanguage } from "@/components/providers/language-provider";
import { uploadBatch } from "@/lib/upload-limits";
import type { EntryMediaItem, EntryType } from "@/lib/types";

export function ImageUploader({
  recordDate,
  entryType,
  initialItems,
}: {
  recordDate: string;
  entryType: EntryType;
  initialItems: EntryMediaItem[];
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const { messages } = useLanguage();
  const [items, setItems] = useState(initialItems);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState("");

  async function refreshItems() {
    const response = await fetch(`/api/media/${entryType}/${recordDate}`);

    if (!response.ok) {
      throw new Error(messages.images.refreshError);
    }

    const payload = (await response.json()) as { media: EntryMediaItem[] };
    setItems(payload.media);
  }

  async function handleUpload(event: React.ChangeEvent<HTMLInputElement>) {
    if (!event.target.files || event.target.files.length === 0) {
      return;
    }

    setError("");
    setIsBusy(true);

    try {
      const result = await uploadBatch(`/api/media/${entryType}/${recordDate}`, "images", Array.from(event.target.files), true);

      if (!result.ok) {
        setError(`${messages.images.uploadError} ${result.message}`);

        // Some files may have been saved (or the one in flight); show the real state.
        await refreshItems().catch(() => undefined);

        return;
      }

      await refreshItems();

      if (inputRef.current) {
        inputRef.current.value = "";
      }
    } catch {
      setError(messages.images.uploadError);
    } finally {
      setIsBusy(false);
    }
  }

  async function handleDelete(id: string) {
    setError("");
    setIsBusy(true);

    try {
      const response = await fetch(`/api/files/${id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        setError(messages.images.deleteError);
        return;
      }

      setItems((current) => current.filter((item) => item.id !== id));
    } catch {
      setError(messages.images.deleteError);
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <section className="app-card rounded-[28px] p-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-[var(--app-text)]">{messages.images.title}</p>
          <p className="mt-1 text-sm leading-6 text-[var(--app-muted)]">
            {messages.images.description}
          </p>
        </div>
        {isBusy ? <span className="text-xs text-[var(--app-muted)]">{messages.images.syncing}</span> : null}
      </div>

      <div className="mt-4 grid grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="flex aspect-square flex-col items-center justify-center rounded-[24px] border border-dashed border-[var(--app-primary)]/35 bg-[var(--app-primary)]/8 text-[var(--app-primary-deep)] transition hover:bg-[var(--app-primary)]/14"
        >
          <ImagePlus className="h-7 w-7" />
          <span className="mt-2 text-xs font-medium">{messages.images.add}</span>
        </button>

        {items.map((item) => (
          <div key={item.id} className="relative aspect-square overflow-hidden rounded-[24px] bg-[#eef4eb]">
            <Image
              src={`/api/files/${item.id}`}
              alt={item.originalName}
              fill
              unoptimized
              sizes="(max-width: 430px) 33vw, 140px"
              className="object-cover"
            />
            <button
              type="button"
              onClick={() => handleDelete(item.id)}
              className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm"
              aria-label={`${messages.files.delete} ${item.originalName}`}
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleUpload}
        className="hidden"
      />

      {error ? <p className="mt-4 rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-500">{error}</p> : null}
    </section>
  );
}

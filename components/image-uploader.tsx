"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { ImagePlus, Trash2 } from "lucide-react";

import { useLanguage } from "@/components/providers/language-provider";
import { ErrorNote, SectionLabel } from "@/components/ui";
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
    if (!window.confirm(messages.images.deleteConfirm)) {
      return;
    }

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
    <section>
      <SectionLabel aside={isBusy ? <span className="text-xs text-ink-3">{messages.images.syncing}</span> : null}>
        {messages.images.title}
      </SectionLabel>

      {/* Delete badges hang off each tile's corner (outside the photo) so a tap on the photo always previews. */}
      {/* The photo itself only previews; deleting is a separate button under it, so a tap can't delete by accident. */}
      <div className="grid grid-cols-4 gap-x-2 gap-y-1">
        {items.map((item) => (
          <div key={item.id}>
            <div className="relative aspect-square">
              <a
                href={`/api/files/${item.id}`}
                target="_blank"
                rel="noreferrer"
                aria-label={item.originalName}
                className="absolute inset-0 block overflow-hidden rounded-2xl bg-surface-2 focus-visible:outline-offset-2"
              >
                <Image
                  src={`/api/files/${item.id}`}
                  alt={item.originalName}
                  fill
                  unoptimized
                  sizes="25vw"
                  className="object-cover"
                />
              </a>
            </div>
            <button
              type="button"
              onClick={() => handleDelete(item.id)}
              disabled={isBusy}
              className="flex h-10 w-full items-center justify-center gap-1 text-xs text-ink-2"
              aria-label={`${messages.files.delete} ${item.originalName}`}
            >
              <Trash2 className="h-3.5 w-3.5" />
              {messages.files.delete}
            </button>
          </div>
        ))}

        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={isBusy}
          className="flex aspect-square flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-ink-3 text-ink-2 transition active:scale-95"
        >
          <ImagePlus className="h-6 w-6" />
          <span className="text-[11px]">{messages.images.add}</span>
        </button>
      </div>

      <input ref={inputRef} type="file" accept="image/*" multiple onChange={handleUpload} className="hidden" />

      {error ? (
        <div className="mt-3">
          <ErrorNote>{error}</ErrorNote>
        </div>
      ) : null}
    </section>
  );
}

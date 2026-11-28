"use client";

import { useRef, useState } from "react";
import { Download, File, FileImage, FileText, FileUp, Trash2 } from "lucide-react";

import { useLanguage } from "@/components/providers/language-provider";
import { ErrorNote, IconButton, SectionLabel } from "@/components/ui";
import { uploadBatch } from "@/lib/upload-limits";
import { formatFileDate } from "@/lib/i18n";
import type { UploadedFileItem } from "@/lib/types";
import { cn, formatFileSize } from "@/lib/utils";

const PREVIEWABLE = new Set([
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "image/avif",
  "application/pdf",
  "video/mp4",
  "audio/mpeg",
]);

export function FilesManager({ initialFiles }: { initialFiles: UploadedFileItem[] }) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const { lang, messages } = useLanguage();
  const [files, setFiles] = useState(initialFiles);
  const [error, setError] = useState("");
  const [isPending, setIsPending] = useState(false);

  async function refreshFiles() {
    const response = await fetch("/api/files");

    if (!response.ok) {
      throw new Error(messages.files.refreshError);
    }

    const payload = (await response.json()) as { files: UploadedFileItem[] };
    setFiles(payload.files);
  }

  async function handleUpload(event: React.ChangeEvent<HTMLInputElement>) {
    if (!event.target.files || event.target.files.length === 0) {
      return;
    }

    setError("");
    setIsPending(true);

    try {
      const result = await uploadBatch("/api/files", "files", Array.from(event.target.files), false);

      if (!result.ok) {
        setError(`${messages.files.uploadError} ${result.message}`);

        // Some files may have been saved (or the one in flight); show the real state.
        await refreshFiles().catch(() => undefined);

        return;
      }

      await refreshFiles();

      if (inputRef.current) {
        inputRef.current.value = "";
      }
    } catch {
      setError(messages.files.uploadError);
    } finally {
      setIsPending(false);
    }
  }

  async function handleDelete(id: string) {
    if (!window.confirm(messages.files.deleteConfirm)) {
      return;
    }

    setError("");
    setIsPending(true);

    try {
      const response = await fetch(`/api/files/${id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        setError(messages.files.deleteError);
        return;
      }

      setFiles((current) => current.filter((item) => item.id !== id));
    } catch {
      setError(messages.files.deleteError);
    } finally {
      setIsPending(false);
    }
  }

  return (
    <div className="mt-4">
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={isPending}
        className="flex w-full items-center gap-4 rounded-3xl border border-dashed border-ink-3 px-5 py-5 text-left transition active:scale-[0.99]"
      >
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-ink text-paper">
          <FileUp className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-medium">{isPending ? messages.files.syncing : messages.files.upload}</span>
          <span className="block text-xs text-ink-2">{messages.files.sectionDescription}</span>
        </span>
      </button>
      <input ref={inputRef} type="file" multiple onChange={handleUpload} className="hidden" />

      {error ? (
        <div className="mt-4">
          <ErrorNote>{error}</ErrorNote>
        </div>
      ) : null}

      <SectionLabel aside={files.length > 0 ? <span className="text-xs text-ink-3">{files.length}</span> : null}>
        {messages.files.sectionTitle}
      </SectionLabel>
      {files.length === 0 ? (
        <p className="rounded-3xl border border-line bg-surface px-4 py-5 text-sm leading-6 text-ink-2">{messages.files.empty}</p>
      ) : (
        <div className="rounded-3xl border border-line bg-surface">
          {files.map((file, index) => {
            const Icon = file.mimeType.startsWith("image/") ? FileImage : file.mimeType === "application/pdf" ? FileText : File;
            // Only these are ever served inline (lib/server/uploads.ts); everything else downloads.
            const previewable = PREVIEWABLE.has(file.mimeType);

            return (
              <div key={file.id} className={cn("flex items-center gap-3 py-3 pl-4 pr-2", index > 0 && "border-t border-line")}>
                <a
                  href={previewable ? `/api/files/${file.id}` : `/api/files/${file.id}?download=1`}
                  target={previewable ? "_blank" : undefined}
                  rel="noreferrer"
                  className="flex min-w-0 flex-1 items-center gap-3"
                  aria-label={`${previewable ? messages.files.open : messages.files.download} ${file.originalName}`}
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-2">
                    <Icon className="h-5 w-5 text-ink-2" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-[15px]">{file.originalName}</span>
                    <span className="block text-xs text-ink-2">
                      {formatFileDate(new Date(file.createdAt), lang)} · {formatFileSize(file.fileSize)}
                    </span>
                  </span>
                </a>
                {previewable ? (
                  // Previewable files open on tap, so they also get a separate download button.
                  <a
                    href={`/api/files/${file.id}?download=1`}
                    className="flex h-10 w-10 items-center justify-center rounded-full text-ink-2 hover:bg-surface-2"
                    aria-label={`${messages.files.download} ${file.originalName}`}
                  >
                    <Download className="h-4 w-4" />
                  </a>
                ) : null}
                <IconButton
                  label={`${messages.files.delete} ${file.originalName}`}
                  onClick={() => handleDelete(file.id)}
                  disabled={isPending}
                  className="text-ink-3"
                >
                  <Trash2 className="h-4 w-4" />
                </IconButton>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

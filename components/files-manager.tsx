"use client";

import { useRef, useState } from "react";
import { Download, Eye, FileUp, Trash2 } from "lucide-react";

import { useLanguage } from "@/components/providers/language-provider";
import { uploadBatch } from "@/lib/upload-limits";
import { formatFileDate } from "@/lib/i18n";
import type { UploadedFileItem } from "@/lib/types";
import { formatFileSize } from "@/lib/utils";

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
    <div className="space-y-4">
      <div className="app-card rounded-[28px] p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-[var(--app-text)]">{messages.files.sectionTitle}</p>
            <p className="mt-1 text-sm leading-6 text-[var(--app-muted)]">
              {messages.files.sectionDescription}
            </p>
          </div>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="flex shrink-0 items-center gap-2 rounded-full bg-[var(--app-primary)] px-4 py-2 text-sm font-medium text-white"
          >
            <FileUp className="h-4 w-4" />
            {messages.files.upload}
          </button>
        </div>
        <input ref={inputRef} type="file" multiple onChange={handleUpload} className="hidden" />
      </div>

      {error ? <p className="rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-500">{error}</p> : null}

      <div className="space-y-3">
        {files.length === 0 ? (
          <div className="app-card rounded-[28px] p-5 text-sm leading-6 text-[var(--app-muted)]">
            {messages.files.empty}
          </div>
        ) : (
          files.map((file) => (
            <div key={file.id} className="app-card rounded-[28px] p-4">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[var(--app-text)]">
                    {file.originalName}
                  </p>
                  <p className="mt-1 text-xs text-[var(--app-muted)]">
                    {formatFileDate(new Date(file.createdAt), lang)} · {formatFileSize(file.fileSize)}
                  </p>
                  <p className="mt-2 text-xs uppercase tracking-[0.18em] text-[var(--app-primary-deep)]">
                    {file.mimeType}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <a
                    href={`/api/files/${file.id}`}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-full p-2 text-[var(--app-primary-deep)] transition hover:bg-[var(--app-primary)]/10"
                    aria-label={`${messages.files.open} ${file.originalName}`}
                  >
                    <Eye className="h-4 w-4" />
                  </a>
                  <a
                    href={`/api/files/${file.id}?download=1`}
                    className="rounded-full p-2 text-[var(--app-primary-deep)] transition hover:bg-[var(--app-primary)]/10"
                    aria-label={`${messages.files.download} ${file.originalName}`}
                  >
                    <Download className="h-4 w-4" />
                  </a>
                  <button
                    type="button"
                    onClick={() => handleDelete(file.id)}
                    className="rounded-full p-2 text-[var(--app-muted)] transition hover:bg-rose-50 hover:text-rose-500"
                    aria-label={`${messages.files.delete} ${file.originalName}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {isPending ? <p className="text-center text-xs text-[var(--app-muted)]">{messages.files.syncing}</p> : null}
    </div>
  );
}

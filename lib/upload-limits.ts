// Shared by the upload UIs (validate a whole batch before sending anything) and
// lib/server/uploads.ts (enforce per request). Batches are sent one file per
// request; see next.config.ts proxyClientMaxBodySize.
export const MAX_FILE_BYTES = 25 * 1024 * 1024;
export const MAX_BATCH_FILES = 20;

export const IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/heic",
  "image/heif",
  "image/avif",
]);

/** Returns the first problem with a batch, or null if every file is acceptable. */
export function findBatchProblem(files: File[], imagesOnly: boolean) {
  if (files.length > MAX_BATCH_FILES) {
    return `Upload at most ${MAX_BATCH_FILES} files at a time.`;
  }

  for (const file of files) {
    if (file.size > MAX_FILE_BYTES) {
      return `"${file.name}" is larger than ${MAX_FILE_BYTES / 1024 / 1024} MB.`;
    }

    if (imagesOnly && !IMAGE_TYPES.has(file.type)) {
      return `"${file.name}" is not a supported image (JPEG, PNG, WebP, GIF, HEIC, AVIF).`;
    }
  }

  return null;
}

/**
 * Validates the whole batch, then uploads one file per request. Stops at the
 * first failure and reports how many files made it.
 */
export async function uploadBatch(url: string, field: string, files: File[], imagesOnly: boolean) {
  const problem = findBatchProblem(files, imagesOnly);

  if (problem) {
    return { ok: false as const, uploaded: 0, message: problem };
  }

  let uploaded = 0;

  for (const file of files) {
    const formData = new FormData();
    formData.append(field, file);
    let response: Response;

    try {
      response = await fetch(url, { method: "POST", body: formData });
    } catch {
      // Network failure: this file's outcome is unknown, earlier ones are saved.
      return {
        ok: false as const,
        uploaded,
        message: `Network error while uploading "${file.name}". ${uploaded} of ${files.length} uploaded; check the list before retrying.`,
      };
    }

    if (!response.ok) {
      const payload = (await response.json().catch(() => null)) as { message?: string } | null;
      return { ok: false as const, uploaded, message: payload?.message ?? `Upload failed (${response.status}).` };
    }

    uploaded += 1;
  }

  return { ok: true as const, uploaded, message: "" };
}

import { randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, open, realpath, rename, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";

import { query, withTransaction } from "@/lib/server/db";
import { compressPhoto, renameExtension } from "@/lib/server/photo-compression.mjs";
import type { EntryType, UploadedFileItem } from "@/lib/types";
import { IMAGE_TYPES, MAX_BATCH_FILES, MAX_FILE_BYTES } from "@/lib/upload-limits";

// UPLOAD_DIR overrides the location (used by the isolated end-to-end test instance).
export const UPLOAD_ROOT = process.env.UPLOAD_DIR ? path.resolve(process.env.UPLOAD_DIR) : path.join(process.cwd(), "uploads");
// Files being deleted are parked here until the database delete has committed.
const TRASH_DIR = path.join(UPLOAD_ROOT, ".trash");

// Total size of everything in uploads/ (per uploaded_files). Uploads that would
// exceed it are refused with 413.
export const MAX_TOTAL_BYTES = 20 * 1024 * 1024 * 1024;

// One request carries at most MAX_REQUEST_BYTES of files. The UIs validate a
// whole batch with lib/upload-limits.ts and then send one file per request, so
// the proxy body buffer (next.config.ts proxyClientMaxBodySize) stays small.
export const MAX_REQUEST_BYTES = MAX_FILE_BYTES;
const MAX_REQUEST_FILES = MAX_BATCH_FILES;

// ISO-BMFF ("ftyp") brands: major brand at bytes 8-12, compatible brands from 16.
function ftypBrands(head: Buffer) {
  if (head.length < 12 || head.subarray(4, 8).toString("latin1") !== "ftyp") {
    return new Set<string>();
  }

  const boxSize = Math.min(head.readUInt32BE(0), head.length);
  const brands = new Set([head.subarray(8, 12).toString("latin1")]);

  for (let offset = 16; offset + 4 <= boxSize; offset += 4) {
    brands.add(head.subarray(offset, offset + 4).toString("latin1"));
  }

  return brands;
}

const hasBrand = (head: Buffer, wanted: string[]) => {
  const brands = ftypBrands(head);
  return wanted.some((brand) => brands.has(brand));
};

// Leading bytes that must match before a declared type is rendered inline.
// Anything without a matching signature (HTML, SVG, unknown, or a mislabeled
// file) is served as a download.
const SIGNATURES: Record<string, (head: Buffer) => boolean> = {
  "image/jpeg": (h) => h[0] === 0xff && h[1] === 0xd8 && h[2] === 0xff,
  "image/png": (h) => h.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  "image/gif": (h) => h.subarray(0, 4).toString("latin1") === "GIF8",
  "image/webp": (h) => h.subarray(0, 4).toString("latin1") === "RIFF" && h.subarray(8, 12).toString("latin1") === "WEBP",
  "image/heic": (h) => hasBrand(h, ["heic", "heix", "heim", "heis", "hevc", "hevx"]),
  "image/heif": (h) => hasBrand(h, ["mif1", "msf1", "heic", "heix"]),
  "image/avif": (h) => hasBrand(h, ["avif", "avis"]),
  "video/mp4": (h) => hasBrand(h, ["isom", "iso2", "iso4", "iso5", "iso6", "mp41", "mp42", "avc1", "M4V ", "dash"]),
  "audio/mpeg": (h) => h.subarray(0, 3).toString("latin1") === "ID3" || (h[0] === 0xff && (h[1] & 0xe0) === 0xe0),
  "application/pdf": (h) => h.subarray(0, 5).toString("latin1") === "%PDF-",
};

// UUID plus an optional extension. Legacy uploads kept the original extension
// as-is (any case, possibly non-ASCII), so only separators and NUL are refused;
// resolveStoredFile additionally confines the real path to UPLOAD_ROOT.
const STORED_NAME_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(\.[^/\\\0]{1,200})?$/i;

export class UploadError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 413,
  ) {
    super(message);
  }
}

function safeExtension(fileName: string) {
  const extension = path.extname(fileName).toLowerCase();
  return /^\.[a-z0-9]{1,10}$/.test(extension) ? extension : "";
}

/** Parses a multipart body and returns the files under `field`, enforcing size limits. */
export async function readUploadForm(request: Request, field: string, options: { imagesOnly: boolean }) {
  const declaredLength = Number(request.headers.get("content-length") ?? 0);

  if (declaredLength > MAX_REQUEST_BYTES + 1024 * 1024) {
    throw new UploadError(`Upload at most ${MAX_REQUEST_BYTES / 1024 / 1024} MB per request.`, 413);
  }

  let formData: FormData;

  try {
    formData = await request.formData();
  } catch {
    // Without Content-Length a truncated body also ends up here.
    throw new UploadError(
      `Upload could not be read. It may be malformed or larger than ${MAX_REQUEST_BYTES / 1024 / 1024} MB.`,
      400,
    );
  }

  const files = formData.getAll(field).filter((entry): entry is File => entry instanceof File);

  if (files.length === 0) {
    throw new UploadError("Choose at least one file to upload.", 400);
  }

  if (files.length > MAX_REQUEST_FILES) {
    throw new UploadError(`Upload at most ${MAX_REQUEST_FILES} files at a time.`, 413);
  }

  let total = 0;

  // Validate the whole batch before anything is written.
  for (const file of files) {
    if (file.size > MAX_FILE_BYTES) {
      throw new UploadError(`"${file.name}" is larger than ${MAX_FILE_BYTES / 1024 / 1024} MB.`, 413);
    }

    if (options.imagesOnly && !IMAGE_TYPES.has(file.type)) {
      throw new UploadError(`"${file.name}" is not a supported image (JPEG, PNG, WebP, GIF, HEIC, AVIF).`, 400);
    }

    total += file.size;
  }

  if (total > MAX_REQUEST_BYTES) {
    throw new UploadError(`Upload at most ${MAX_REQUEST_BYTES / 1024 / 1024} MB per request.`, 413);
  }

  return files;
}

/**
 * Writes every file to disk, then records them all in one transaction. If any
 * step fails, files already written by this call are removed again.
 */
export async function persistUploads(
  files: File[],
  meta: { bucket: "files" } | { bucket: "entry"; recordDate: string; entryType: EntryType },
) {
  await mkdir(UPLOAD_ROOT, { recursive: true });

  const incoming = files.reduce((sum, file) => sum + file.size, 0);
  const { rows: usage } = await query<{ total: string | null }>("SELECT SUM(file_size) AS total FROM uploaded_files");

  if (Number(usage[0]?.total ?? 0) + incoming > MAX_TOTAL_BYTES) {
    throw new UploadError(`Storage is full (limit ${MAX_TOTAL_BYTES / 1024 ** 3} GB). Delete some files first.`, 413);
  }

  const written: string[] = [];

  try {
    const rows: Array<{ id: string; storedName: string; originalName: string; mimeType: string; size: number }> = [];

    for (const file of files) {
      const id = randomUUID();
      let bytes: Buffer = Buffer.from(await file.arrayBuffer());
      let originalName = file.name;
      let mimeType = file.type || "application/octet-stream";
      let extension = safeExtension(file.name);

      // Entry photos are shrunk and stripped of metadata; the original is not kept.
      // The file library ("files" bucket) always stores the original bytes.
      if (meta.bucket === "entry") {
        const compressed = await compressPhoto(bytes, mimeType);

        if (compressed) {
          bytes = compressed.buffer;
          mimeType = compressed.mimeType;
          extension = compressed.extension;
          originalName = renameExtension(file.name, compressed.extension);
        }
      }

      const storedName = `${id}${extension}`;
      const absolutePath = path.join(UPLOAD_ROOT, storedName);

      // Recorded before writing so a half-written file is cleaned up too.
      written.push(absolutePath);
      await writeFile(absolutePath, bytes, { flag: "wx" });
      rows.push({ id, storedName, originalName, mimeType, size: bytes.length });
    }

    await withTransaction(async (client) => {
      for (const row of rows) {
        await client.query(
          `
            INSERT INTO uploaded_files (
              id, original_name, stored_name, relative_path, mime_type, file_size, bucket, record_date, entry_type
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
          `,
          [
            row.id,
            row.originalName,
            row.storedName,
            `uploads/${row.storedName}`,
            row.mimeType,
            row.size,
            meta.bucket,
            meta.bucket === "entry" ? meta.recordDate : null,
            meta.bucket === "entry" ? meta.entryType : null,
          ],
        );
      }
    });
  } catch (error) {
    await Promise.all(written.map((file) => unlink(file).catch(() => undefined)));
    throw error;
  }
}

/**
 * Resolves a stored file inside UPLOAD_ROOT. Paths are derived only from
 * stored_name (never from relative_path) and must not escape the root, including
 * via symlinks. Returns null when the file is missing or the name is invalid.
 */
async function resolveStoredFile(storedName: string) {
  if (!STORED_NAME_PATTERN.test(storedName)) {
    return null;
  }

  try {
    const root = await realpath(UPLOAD_ROOT);
    const resolved = await realpath(path.join(root, storedName));

    if (path.dirname(resolved) !== root) {
      return null;
    }

    const info = await stat(resolved);
    return info.isFile() ? { path: resolved, size: info.size } : null;
  } catch {
    return null;
  }
}

/**
 * Deletes the database record and the stored file without leaving them out of
 * sync: the file is first moved (atomically, same directory tree) into .trash/,
 * then the row is deleted; if that fails the file is moved back, and only after
 * the commit is the parked file removed. A crash in between can at worst leave
 * an orphan in .trash/, never a record pointing at a missing file.
 */
export async function deleteStoredUpload(id: string, storedName: string) {
  if (!STORED_NAME_PATTERN.test(storedName)) {
    throw new Error(`Refusing to delete file with unexpected stored name: ${storedName}`);
  }

  const livePath = path.join(UPLOAD_ROOT, storedName);
  const parkedPath = path.join(TRASH_DIR, `${randomUUID()}-${storedName}`);
  let parked = false;

  await mkdir(TRASH_DIR, { recursive: true });

  try {
    await rename(livePath, parkedPath);
    parked = true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw error;
    }
  }

  try {
    await withTransaction(async (client) => {
      await client.query("DELETE FROM uploaded_files WHERE id = $1", [id]);
    });
  } catch (error) {
    if (parked) {
      await rename(parkedPath, livePath).catch((restoreError) => {
        console.error(`Could not restore ${storedName} after failed delete:`, restoreError);
      });
    }

    throw error;
  }

  if (parked) {
    await unlink(parkedPath).catch((error) => {
      console.error(`Deleted record ${id} but could not remove parked file ${parkedPath}:`, error);
    });
  }
}

async function readHead(filePath: string) {
  const handle = await open(filePath, "r");

  try {
    const buffer = Buffer.alloc(64);
    const { bytesRead } = await handle.read(buffer, 0, 64, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}

function contentDisposition(kind: "inline" | "attachment", fileName: string) {
  const fallback = fileName.replace(/[^\x20-\x7e]|["\\]/g, "_") || "file";
  return `${kind}; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}

export async function buildFileResponse(file: UploadedFileItem, download: boolean) {
  const stored = await resolveStoredFile(file.storedName);

  if (!stored) {
    return null;
  }

  const signature = SIGNATURES[file.mimeType];
  const inline = !download && Boolean(signature?.(await readHead(stored.path)));
  const headers: Record<string, string> = {
    "Content-Type": inline ? file.mimeType : "application/octet-stream",
    "Content-Length": String(stored.size),
    "Content-Disposition": contentDisposition(inline ? "inline" : "attachment", file.originalName),
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "private, max-age=0, must-revalidate",
  };

  // Every response is sandboxed except verified PDFs shown inline: browsers'
  // built-in PDF viewers refuse to run under a sandbox CSP. PDF viewers run
  // documents in their own isolated context, not as scripts of this origin.
  if (!(inline && file.mimeType === "application/pdf")) {
    headers["Content-Security-Policy"] = "default-src 'none'; img-src 'self'; media-src 'self'; sandbox";
  }

  const body = Readable.toWeb(createReadStream(stored.path)) as ReadableStream<Uint8Array>;
  return new Response(body, { headers });
}

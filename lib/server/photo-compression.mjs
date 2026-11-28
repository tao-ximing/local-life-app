// Shrinks photos attached to diary/diet/fitness entries before they are stored.
// Shared by lib/server/uploads.ts (every new entry photo) and one-off import
// scripts, so old and new photos follow the same rule.
//
// Rule: auto-rotate by EXIF, fit inside MAX_EDGE x MAX_EDGE, re-encode as JPEG,
// drop all metadata (EXIF, including GPS). The original is discarded. If the
// image cannot be decoded (e.g. HEIC: the prebuilt sharp has no HEVC decoder),
// is animated, or would not get smaller, null is returned and the caller keeps
// the original bytes.
import sharp from "sharp";

export const MAX_EDGE = 2048;
export const JPEG_QUALITY = 82;

// Formats sharp can decode here. GIF is left alone (may be animated).
const COMPRESSIBLE = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"]);

/**
 * @param {Buffer} input
 * @param {string} mimeType
 * @returns {Promise<{ buffer: Buffer, mimeType: "image/jpeg", extension: ".jpg" } | null>}
 */
export async function compressPhoto(input, mimeType) {
  if (!COMPRESSIBLE.has(mimeType)) {
    return null;
  }

  try {
    const image = sharp(input, { failOn: "error" });
    const meta = await image.metadata();

    if ((meta.pages ?? 1) > 1) {
      return null;
    }

    const buffer = await image
      .rotate()
      .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: JPEG_QUALITY, mozjpeg: true })
      .toBuffer();

    return buffer.length < input.length ? { buffer, mimeType: "image/jpeg", extension: ".jpg" } : null;
  } catch (error) {
    console.warn("Photo compression skipped, keeping original:", error instanceof Error ? error.message : error);
    return null;
  }
}

/** Swaps the extension of a display name, e.g. "IMG_1.PNG" -> "IMG_1.jpg". */
export function renameExtension(fileName, extension) {
  const dot = fileName.lastIndexOf(".");
  return `${dot > 0 ? fileName.slice(0, dot) : fileName || "photo"}${extension}`;
}

import { ConvexError } from "convex/values";

/**
 * What clients may upload. Enforced when minting upload URLs, so a signed URL can
 * never be used to store arbitrary content (e.g. HTML/JS in the public avatar bucket).
 */

/** Image extension → the only Content-Type we'll sign for it. */
export const IMAGE_TYPES: Record<string, string> = {
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    heic: "image/heic",
    heif: "image/heif",
    webp: "image/webp",
};

/** Matches the client limits in apps/expo/src/utils/mediaHelper.ts (`MAX_SIZE`). */
export const MAX_IMAGE_BYTES = 10_000_000;
export const MAX_VIDEO_BYTES = 200_000_000; // also Stream's basic direct-upload ceiling

/**
 * Thumbnails: the client renders 1200px JPEGs at quality 0.7 (roughly 150–300 KB;
 * older app builds send ~400px ones).
 * The cap leaves room for detailed images without letting the thumbnail slot hold a
 * second full-size original.
 */
export const MAX_THUMBNAIL_BYTES = 1_000_000;
/** Thumbnails are always JPEG; it's the only type the thumbnail upload URL is signed for. */
export const THUMBNAIL_CONTENT_TYPE = "image/jpeg";

/** Normalizes and validates an image extension + content type pair. Throws on anything else. */
export function assertAllowedImage(extension: string, contentType: string): { extension: string; contentType: string } {
    const ext = extension.toLowerCase().replace(/^\./, "");
    const expected = IMAGE_TYPES[ext];
    // Accept the common `image/jpg` alias some pickers report.
    const type = contentType.toLowerCase() === "image/jpg" ? "image/jpeg" : contentType.toLowerCase();
    if (!expected || type !== expected) {
        throw new ConvexError(`Unsupported image type: .${ext} (${contentType})`);
    }
    return { extension: ext, contentType: expected };
}

export function assertValidSize(size: number, max: number): void {
    if (!Number.isInteger(size) || size <= 0) throw new ConvexError("Invalid file size");
    if (size > max) throw new ConvexError(`File is too large (max ${Math.round(max / 1_000_000)} MB)`);
}

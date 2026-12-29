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
/** Room for 5 minutes of 4K60 HEVC (about 400 MB a minute on iPhone). */
export const MAX_VIDEO_BYTES = 3_000_000_000;
/** Stream's ceiling for basic (single POST) uploads, which app builds before 1.1.3 use. Larger ones go through R2 (videoUploads.ts). */
export const MAX_BASIC_VIDEO_BYTES = 200_000_000;
/** Longest video users may upload. */
export const MAX_VIDEO_SECONDS = 300;
/** Limit given to Stream: a little over ours, so a "5:00" video that's really 300.4s still processes. */
export const STREAM_MAX_DURATION_SECONDS = MAX_VIDEO_SECONDS + 5;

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

/** Rejects videos Stream would accept and then fail while processing. Unknown (0 or absent) durations pass. */
export function assertValidVideoDuration(durationMs: number | undefined): void {
    if (durationMs !== undefined && durationMs > STREAM_MAX_DURATION_SECONDS * 1000) {
        throw new ConvexError(`Videos can be up to ${MAX_VIDEO_SECONDS / 60} minutes long`);
    }
}

export function assertValidSize(size: number, max: number): void {
    if (!Number.isInteger(size) || size <= 0) throw new ConvexError("Invalid file size");
    if (size > max) {
        const limit = max >= 1_000_000_000 ? `${max / 1_000_000_000} GB` : `${Math.round(max / 1_000_000)} MB`;
        throw new ConvexError(`File is too large (max ${limit})`);
    }
}

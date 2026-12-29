/** Pure rules for background video uploads (see videoUploads.ts). */

/**
 * Bytes per part. R2 needs every part but the last to be the same size (at least 5 MiB).
 * Few, large parts: iOS schedules background transfers better that way.
 */
export const VIDEO_PART_BYTES = 64 * 1024 * 1024;

/** How long signed part URLs work. The client gets fresh ones whenever it resumes. */
export const PART_URL_TTL_SECONDS = 24 * 60 * 60;

/** Unfinished uploads are dropped after this; R2 discards their parts at 7 days anyway. */
export const VIDEO_UPLOAD_MAX_AGE_MS = 6 * 24 * 60 * 60_000;

/** A finishing attempt that hasn't reported back in this long has died; another may take over. */
export const FINISH_LEASE_MS = 5 * 60_000;

/** Size of each part, in order. */
export function videoPartSizes(size: number, partBytes: number): number[] {
    return Array.from({ length: Math.ceil(size / partBytes) }, (_, i) => Math.min(partBytes, size - i * partBytes));
}

/** Zero-based indexes of parts R2 doesn't have yet. A part of the wrong size doesn't count. */
export function missingVideoParts(
    size: number,
    partBytes: number,
    received: { partNumber: number; size: number }[],
): number[] {
    const sizes = new Map(received.map((part) => [part.partNumber, part.size]));
    return videoPartSizes(size, partBytes).flatMap((expected, i) => (sizes.get(i + 1) === expected ? [] : [i]));
}

/**
 * Delay until the server next checks whether all parts are in. The app also asks as soon
 * as it can; this covers uploads that finish while it isn't running. Grows with age, so
 * videos appear promptly and abandoned uploads cost little.
 */
export function videoUploadPollDelay(ageMs: number): number {
    return Math.min(60 * 60_000, Math.max(60_000, ageMs / 10));
}

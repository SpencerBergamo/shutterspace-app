/**
 * Video status sync with Cloudflare Stream.
 *
 * Stream allows a single webhook per account, and dev and prod share one account,
 * so whichever deployment the webhook doesn't point at never hears about ready
 * videos. The backend therefore polls Stream itself after each upload (and an
 * hourly cron sweeps anything still pending); the webhook is just a fast path.
 */

import { STREAM_MAX_DURATION_SECONDS } from "./uploadPolicy";

/** Delays (ms) between status checks after a video is committed. */
export const VIDEO_STATUS_POLL_DELAYS_MS = [
    30_000,
    60_000,
    2 * 60_000,
    5 * 60_000,
    10 * 60_000,
    30 * 60_000,
    60 * 60_000,
] as const;

/** Pending videos younger than this are left to the per-upload poll. */
export const VIDEO_RECONCILE_MIN_AGE_MS = 15 * 60_000;

/** Max Stream lookups per reconcile run. */
export const VIDEO_RECONCILE_BATCH = 50;

export type StreamVideoLookup =
    | { found: false }
    | { found: true; readyToStream?: boolean; state?: string; errorCode?: string; durationSeconds?: number };

/**
 * Over our length limit. Stream enforces it for direct uploads, but not when it copies a
 * video from a URL (videoUploads.ts), and the length the app reports can't be trusted.
 */
function isTooLong(lookup: StreamVideoLookup): boolean {
    return lookup.found && (lookup.durationSeconds ?? 0) > STREAM_MAX_DURATION_SECONDS;
}

/**
 * Maps a Stream lookup to the media status to store, or `null` if the video is
 * still uploading or processing. A video Stream no longer has (expired direct
 * upload, deleted) can never become ready, so it's `error`.
 */
export function resolveStreamVideoStatus(lookup: StreamVideoLookup): "ready" | "error" | null {
    if (!lookup.found || isTooLong(lookup)) return "error";
    if (lookup.readyToStream === true || lookup.state === "ready") return "ready";
    if (lookup.state === "error") return "error";
    return null;
}

/** Why a video failed, for `media.errorCode`: Stream's `errorReasonCode`, or ours when the video is gone. */
export function streamErrorCode(lookup: StreamVideoLookup): string | undefined {
    if (!lookup.found) return "ERR_NOT_FOUND";
    if (isTooLong(lookup)) return "ERR_DURATION_EXCEED_CONSTRAINT";
    return lookup.errorCode || undefined;
}

/** Delay before the next poll, or `null` once the schedule is exhausted (the cron takes over). */
export function nextVideoStatusPollDelay(attempt: number): number | null {
    return VIDEO_STATUS_POLL_DELAYS_MS[attempt] ?? null;
}

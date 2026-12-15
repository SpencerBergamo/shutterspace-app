/**
 * Video status sync with Cloudflare Stream.
 *
 * Stream allows a single webhook per account, and dev and prod share one account,
 * so whichever deployment the webhook doesn't point at never hears about ready
 * videos. The backend therefore polls Stream itself after each upload (and an
 * hourly cron sweeps anything still pending); the webhook is just a fast path.
 */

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
    | { found: true; readyToStream?: boolean; state?: string };

/**
 * Maps a Stream lookup to the media status to store, or `null` if the video is
 * still uploading or processing. A video Stream no longer has (expired direct
 * upload, deleted) can never become ready, so it's `error`.
 */
export function resolveStreamVideoStatus(lookup: StreamVideoLookup): "ready" | "error" | null {
    if (!lookup.found) return "error";
    if (lookup.readyToStream === true || lookup.state === "ready") return "ready";
    if (lookup.state === "error") return "error";
    return null;
}

/** Delay before the next poll, or `null` once the schedule is exhausted (the cron takes over). */
export function nextVideoStatusPollDelay(attempt: number): number | null {
    return VIDEO_STATUS_POLL_DELAYS_MS[attempt] ?? null;
}

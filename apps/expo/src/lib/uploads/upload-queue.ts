import { useMediaStore, type PendingUpload } from "@/src/store/useMediaStore";
import { api } from "@shutterspace/backend/convex/_generated/api";
import type { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import type { ConvexReactClient } from "convex/react";
import { ConvexError } from "convex/values";
import Constants from "expo-constants";
import { File, UploadType, type UploadOptions, type UploadResult } from "expo-file-system";
import { addNetworkStateListener, getNetworkStateAsync, type NetworkState } from "expo-network";
import { AppState, Platform } from "react-native";
import { removeOtherParts, uploadParts } from "./background-parts";
import { generateThumbnail, THUMBNAIL_LONG_EDGE } from "./thumbnail";
import { clearUploadProgress, setUploadProgress } from "./upload-progress";
import type { MediaIdentifier, ThumbnailState, UploadAsset, UploadTarget } from "./types";

/**
 * Persistent, resumable upload queue for album media.
 *
 * Images → Cloudflare R2 via a presigned PUT (`r2.prepareImageUpload`), then a 1200px
 * JPEG thumbnail next to it (`r2.prepareThumbnailUpload`; best effort).
 * Then the `media` row is committed with `media.createMedia` (idempotent per `assetId`).
 *
 * Videos → R2 in parts that the OS sends in the background (`background-parts.ts`). The
 * backend tracks them, joins them, hands the video to Cloudflare Stream and creates the
 * `media` row (`videoUploads.prepare`), so a video can finish while the app isn't running.
 *
 * Jobs live in the persisted `useMediaStore`, checkpointed per stage, so:
 * - a network drop retries with exponential backoff from the failed stage,
 * - going offline pauses the queue; coming back online (or foregrounding the app) resumes it,
 * - an app restart picks up where it left off.
 */

const MAX_ATTEMPTS = 8;
const BACKOFF_BASE_MS = 1_000;
const BACKOFF_CAP_MS = 60_000;
/** Keep `success` entries this long so UIs can show a confirmation. */
const SUCCESS_LINGER_MS = 3_000;
/** R2 presigned URLs are signed for 1h (`MEDIA_DELIVERY_URL_TTL_SECONDS`); refresh with margin. */
const R2_TARGET_TTL_MS = 55 * 60_000;
/**
 * Jobs processed at once. Photos go one at a time. iOS takes several videos so they all
 * continue in the background; Android sends from our process, one by one.
 */
const MAX_RUNNING = { image: 1, video: Platform.OS === "ios" ? 3 : 1 };
/** How often, and how many times, to ask whether the backend has finished a sent video. */
const FINISHING_POLL_MS = 3_000;
const FINISHING_POLLS = 10;
const SIMULATED_UPLOAD_MS = 1_200;
/**
 * Failed attempts of the thumbnail step before the media commits without one. Lower
 * than `MAX_ATTEMPTS` so a broken thumbnail never costs the user the original.
 */
const THUMBNAIL_MAX_ATTEMPTS = 3;
/** A transfer that moves no bytes for this long is cancelled and retried. */
const STALL_TIMEOUT_MS = 60_000;
/** `error` on jobs parked because the device is offline (UIs key off this). */
export const OFFLINE_REASON = "Waiting for connection";

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

/** Won't succeed by retrying (validation, permissions, archived album, missing file). */
class PermanentUploadError extends Error { }
/** The signed upload URL was refused (expired / already used); get a fresh one and retry. */
class TargetRejectedError extends Error { }

function isPermanent(error: unknown): boolean {
  if (error instanceof PermanentUploadError) return true;
  // Application errors thrown by our Convex functions. Convex redacts plain server
  // `Error`s to "Server Error"; those are logic failures too, not connectivity.
  if (error instanceof ConvexError) return true;
  return error instanceof Error && error.message.includes("Server Error");
}

export function describeUploadError(error: unknown): string {
  if (error instanceof ConvexError) return String(error.data);
  if (error instanceof Error) return error.message;
  return "Unknown error";
}

function backoffDelay(attempt: number): number {
  const exp = Math.min(BACKOFF_CAP_MS, BACKOFF_BASE_MS * 2 ** attempt);
  // Full jitter so many queued items don't retry in lockstep.
  return Math.round(exp / 2 + Math.random() * (exp / 2));
}

// ---------------------------------------------------------------------------
// Queue state
// ---------------------------------------------------------------------------

let client: ConvexReactClient | null = null;
let online = true;
const running = new Set<string>();
let wakeTimer: ReturnType<typeof setTimeout> | null = null;

const store = () => useMediaStore.getState();
const getJob = (assetId: string): PendingUpload | undefined => store().pendingUploads[assetId];
const patch = (assetId: string, fields: Partial<PendingUpload>) =>
  store().patchPendingUpload(assetId, fields);

function isOnline(state: NetworkState): boolean {
  // `isInternetReachable` is null while unknown; only treat an explicit false as offline.
  return state.isConnected !== false && state.isInternetReachable !== false;
}

/**
 * Starts processing (call once, while authenticated). Returns a stop function.
 * Safe to call again after stopping, e.g. on sign-out → sign-in.
 */
export function startUploadQueue(convex: ConvexReactClient): () => void {
  client = convex;

  const networkSub = addNetworkStateListener((state) => {
    const wasOnline = online;
    online = isOnline(state);
    if (online && !wasOnline) resumeWaiting();
    kick();
  });

  getNetworkStateAsync()
    .then((state) => {
      online = isOnline(state);
      kick();
    })
    .catch(() => { });

  const appStateSub = AppState.addEventListener("change", (state) => {
    if (state === "active") kick();
  });

  // Persisted jobs only exist after the store rehydrates from AsyncStorage.
  const unsubHydration = useMediaStore.persist.onFinishHydration(() => {
    recoverAfterRestart();
    kick();
  });

  if (useMediaStore.persist.hasHydrated()) {
    recoverAfterRestart();
    kick();
  }

  return () => {
    client = null;
    networkSub.remove();
    appStateSub.remove();
    unsubHydration();
    if (wakeTimer) clearTimeout(wakeTimer);
    wakeTimer = null;
  };
}

/** Adds an upload and starts it as soon as possible. */
export function enqueueUpload(
  albumId: Id<"albums">,
  asset: UploadAsset,
  options: { albumTitle?: string; deleteFileOnSuccess?: boolean; simulated?: boolean } = {},
) {
  store().addPendingUpload([
    {
      assetId: asset.assetId,
      albumId,
      uri: asset.uri,
      filename: asset.filename,
      type: asset.type,
      width: asset.width ?? 0,
      height: asset.height ?? 0,
      duration: asset.duration,
      timestamp: Date.now(),
      status: "uploading",
      retryCount: 0,
      asset,
      albumTitle: options.albumTitle,
      stage: "prepare",
      deleteFileOnSuccess: options.deleteFileOnSuccess,
      simulated: options.simulated,
    },
  ]);
  kick();
}

/** Manually retry jobs that gave up. Resets their attempt budget. */
export function retryFailedUploads(assetIds?: string[]) {
  for (const job of Object.values(store().pendingUploads)) {
    if (job.status !== "error" || !job.asset) continue;
    if (assetIds && !assetIds.includes(job.assetId)) continue;
    patch(job.assetId, { status: "uploading", retryCount: 0, nextAttemptAt: undefined, error: undefined });
  }
  kick();
}

/** Drop failed jobs (and their local files if the queue owns them). */
export function dismissFailedUploads(assetIds?: string[]) {
  for (const job of Object.values(store().pendingUploads)) {
    if (job.status !== "error") continue;
    if (assetIds && !assetIds.includes(job.assetId)) continue;
    if (job.deleteFileOnSuccess && !job.simulated) deleteLocalFile(job.uri);
    if (job.thumbnail?.uri) deleteLocalFile(job.thumbnail.uri);
    store().removePendingMedia(job.assetId);
  }
  cleanUpParts();
}

// ---------------------------------------------------------------------------
// Scheduling
// ---------------------------------------------------------------------------

function kick() {
  if (wakeTimer) {
    clearTimeout(wakeTimer);
    wakeTimer = null;
  }
  pump();
}

/** Jobs that were mid-flight when the app died, and stale success entries. */
function recoverAfterRestart() {
  const now = Date.now();
  for (const job of Object.values(store().pendingUploads)) {
    if (!job.asset) continue; // legacy entry from before the queue existed
    if (job.status === "success" && now - (job.completedAt ?? 0) > SUCCESS_LINGER_MS) {
      store().removePendingMedia(job.assetId);
    }
  }
  cleanUpParts();
}

/** Part files and transfers of videos that are no longer in the queue. */
function cleanUpParts() {
  const uploadIds = () => Object.values(store().pendingUploads).flatMap((job) =>
    job.target?.kind === "parts" ? [job.target.uploadId] : [],
  );
  removeOtherParts(uploadIds).catch((error) => console.warn("[upload-queue] couldn't clean up parts", error));
}

function resumeWaiting() {
  // Connectivity is back: don't make offline-paused jobs sit out their backoff.
  for (const job of Object.values(store().pendingUploads)) {
    if (job.status === "waiting") patch(job.assetId, { nextAttemptAt: undefined });
  }
}

function nextDueJob(): PendingUpload | undefined {
  const now = Date.now();
  const jobs = store().pendingUploads;
  const free = (type: PendingUpload["type"]) =>
    [...running].filter((assetId) => jobs[assetId]?.type === type).length < MAX_RUNNING[type];
  return Object.values(jobs)
    .filter(
      (job) =>
        job.asset &&
        !running.has(job.assetId) &&
        free(job.type) &&
        (job.status === "uploading" || job.status === "waiting") &&
        (job.nextAttemptAt ?? 0) <= now,
    )
    .sort((a, b) => a.timestamp - b.timestamp)[0];
}

function scheduleWake() {
  const now = Date.now();
  // Jobs that are already due are waiting for a running one, which pumps when it ends.
  const waits = Object.values(store().pendingUploads)
    .filter((job) => job.asset && (job.status === "uploading" || job.status === "waiting"))
    .map((job) => job.nextAttemptAt ?? 0)
    .filter((at) => at > now);
  if (waits.length === 0) return;
  if (wakeTimer) clearTimeout(wakeTimer);
  wakeTimer = setTimeout(kick, Math.max(250, Math.min(...waits) - now));
}

/** Starts every job that's due and has room to run. */
function pump() {
  if (!client) return;
  if (!online) {
    // Park everything until the network listener fires.
    for (const job of Object.values(store().pendingUploads)) {
      if (job.asset && job.status === "uploading" && !running.has(job.assetId)) {
        patch(job.assetId, { status: "waiting", error: OFFLINE_REASON });
      }
    }
    return;
  }
  for (let job = nextDueJob(); job; job = nextDueJob()) {
    const { assetId } = job;
    running.add(assetId);
    void runJob(assetId, client).finally(() => {
      running.delete(assetId);
      pump();
    });
  }
  scheduleWake();
}

// ---------------------------------------------------------------------------
// Pipeline
// ---------------------------------------------------------------------------

async function runJob(assetId: string, convex: ConvexReactClient) {
  patch(assetId, { status: "uploading", error: undefined });

  try {
    const initial = getJob(assetId);
    if (!initial?.asset) return;

    if (initial.simulated) {
      await new Promise((resolve) => setTimeout(resolve, SIMULATED_UPLOAD_MS));
      if (!online) throw new Error("Network request failed");
    } else {
      await runStages(assetId, convex);
    }

    clearUploadProgress(assetId);
    const done = getJob(assetId);
    if (done?.deleteFileOnSuccess && !done.simulated) deleteLocalFile(done.uri);
    patch(assetId, {
      status: "success",
      completedAt: Date.now(),
      stage: undefined,
      target: undefined,
      nextAttemptAt: undefined,
    });
    setTimeout(() => {
      if (getJob(assetId)?.status === "success") store().removePendingMedia(assetId);
    }, SUCCESS_LINGER_MS);
  } catch (error) {
    handleFailure(assetId, error);
    // Kept while waiting to retry; a failed job starts over from the user's side.
    if (getJob(assetId)?.status !== "waiting") clearUploadProgress(assetId);
  }
}

async function runStages(assetId: string, convex: ConvexReactClient) {
  // Re-read between stages: each one checkpoints into the store.
  let job = getJob(assetId)!;

  // `commit` is a video an older build already sent to Stream; it only needs its row.
  if (job.type === "video" && job.stage !== "commit") {
    await runVideoUpload(assetId, convex);
    return;
  }

  const targetUsable = job.target?.kind === "r2" && job.target.expiresAt > Date.now();
  if (job.stage === "prepare" || (job.stage === "upload" && !targetUsable)) {
    const target = await prepareTarget(job, convex);
    patch(assetId, { target, stage: "upload" });
    job = getJob(assetId)!;
  }

  if (job.stage === "upload") {
    const identifier = await uploadImage(job.asset!, job.target!, (sent, total) =>
      setUploadProgress(assetId, sent, total),
    );
    patch(assetId, {
      identifier,
      stage: "thumbnail",
      target: undefined,
    });
    job = getJob(assetId)!;
  }

  if (job.stage === "thumbnail") {
    await runThumbnailStage(assetId, convex);
    job = getJob(assetId)!;
  }

  if (job.stage === "commit") {
    await commitMedia(job, convex);
  }
}

/** Exact byte size: required by the backend (per-file cap, usage tracking, and signed into R2 URLs). */
function resolveSize(asset: UploadAsset): number {
  if (asset.size && asset.size > 0) return asset.size;
  const file = new File(asset.uri);
  if (!file.exists) throw new PermanentUploadError("The file is no longer on this device.");
  const size = file.size;
  if (!size) throw new PermanentUploadError("Couldn't read the file size.");
  return size;
}

async function prepareTarget(job: PendingUpload, convex: ConvexReactClient): Promise<UploadTarget> {
  const asset = job.asset!;
  const size = resolveSize(asset);
  if (size !== asset.size) patch(job.assetId, { asset: { ...asset, size } });

  const { uploadUrl, imageId, contentType } = await convex.action(api.r2.prepareImageUpload, {
    albumId: job.albumId,
    filename: asset.filename,
    contentType: asset.mimeType,
    extension: asset.extension,
    incomingSize: size,
  });
  return { kind: "r2", url: uploadUrl, imageId, contentType, expiresAt: Date.now() + R2_TARGET_TTL_MS };
}

/**
 * Sends whatever parts of a video the backend doesn't have yet, until it says the video is
 * in the album. Resumes by itself: the backend knows which parts arrived, including while
 * the app wasn't running.
 */
async function runVideoUpload(assetId: string, convex: ConvexReactClient) {
  const { albumId, asset: original } = getJob(assetId)!;
  const size = resolveSize(original!);
  const asset = { ...original!, size };
  if (size !== original!.size) patch(assetId, { asset });

  let finishingPolls = 0;
  let missingBefore = Infinity;
  for (; ;) {
    const next = await convex.action(api.videoUploads.prepare, {
      albumId,
      assetId,
      filename: asset.filename,
      size,
      durationMs: asset.duration,
      width: asset.width,
      height: asset.height,
      dateTaken: asset.dateTaken,
    });
    if (next.state === "done") return;
    if (next.state === "finishing") {
      if (++finishingPolls > FINISHING_POLLS) throw new Error("The video is still being processed.");
      await new Promise((resolve) => setTimeout(resolve, FINISHING_POLL_MS));
      continue;
    }

    patch(assetId, { stage: "upload", target: { kind: "parts", uploadId: next.uploadId } });
    // Everything was sent, yet the server has no more than before: don't resend in a loop.
    if (next.missing.length >= missingBefore) throw new Error("The server didn't receive the video.");
    missingBefore = next.missing.length;

    const file = new File(asset.uri);
    if (!file.exists) throw new PermanentUploadError("The file is no longer on this device.");
    await uploadParts({
      uploadId: next.uploadId,
      file,
      size,
      partBytes: next.partBytes,
      missing: next.missing,
      onSent: (sent) => setUploadProgress(assetId, sent, size),
      onPartDone: () => {
        // Parts get through: later drops get a full attempt budget again.
        if (getJob(assetId)?.retryCount) patch(assetId, { retryCount: 0 });
      },
      sendDirectly: uploadWithStallTimeout,
    });
  }
}

/**
 * `File.upload` in a foreground session, cancelled if it stops making progress.
 *
 * Not a background session: iOS schedules those itself and can defer them
 * indefinitely without an error, and since photos go one at a time a single stuck
 * transfer blocks the rest. The cost is that a transfer drops when the app is
 * suspended; the queue then retries it. Fine for photos, which are small; videos go
 * through `uploadParts`.
 */
async function uploadWithStallTimeout(file: File, url: string, options: UploadOptions): Promise<UploadResult> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await new Promise<UploadResult>((resolve, reject) => {
      const arm = () => {
        clearTimeout(timer);
        const armedAt = Date.now();
        timer = setTimeout(() => {
          // Fired very late: the app was suspended, not the transfer stalled. Start over.
          if (Date.now() - armedAt > STALL_TIMEOUT_MS * 1.5) return arm();
          // Reject first, so a native task that ignores the cancel can't hang the queue.
          reject(new Error(`Upload stalled: no progress for ${STALL_TIMEOUT_MS / 1000}s`));
          controller.abort();
        }, STALL_TIMEOUT_MS);
      };
      const onProgress: UploadOptions["onProgress"] = (progress) => {
        arm();
        options.onProgress?.(progress);
      };
      arm();
      file
        .upload(url, { ...options, sessionType: "foreground", signal: controller.signal, onProgress })
        .then(resolve, reject);
    });
  } finally {
    clearTimeout(timer);
  }
}

/** Sends a photo natively from disk in one request. */
async function uploadImage(
  asset: UploadAsset,
  target: UploadTarget,
  onSent: (sent: number, total: number) => void,
): Promise<MediaIdentifier> {
  if (target.kind !== "r2") throw new TargetRejectedError("Not an image upload URL.");
  const file = new File(asset.uri);
  if (!file.exists) throw new PermanentUploadError("The file is no longer on this device.");

  // R2 presigned PUT: raw bytes; Content-Type (and length) must match the signature.
  const { status } = await uploadWithStallTimeout(file, target.url, {
    httpMethod: "PUT",
    uploadType: UploadType.BINARY_CONTENT,
    headers: { "Content-Type": target.contentType },
    onProgress: ({ bytesSent, totalBytes }) => onSent(bytesSent, totalBytes),
  });
  if (status < 200 || status >= 300) {
    // 408 / 429 / 5xx are worth retrying against the same URL.
    if (status === 408 || status === 429 || status >= 500) {
      throw new Error(`Upload failed with HTTP ${status}`);
    }
    // Other 4xx: expired signature, etc. → fetch a new target.
    throw new TargetRejectedError(`Upload rejected with HTTP ${status}`);
  }

  if (!asset.width || !asset.height) throw new PermanentUploadError("Image dimensions are missing.");
  return { type: "image", imageId: target.imageId, width: asset.width, height: asset.height };
}

/**
 * Thumbnail step with its own small budget. Transient failures rethrow (normal job
 * backoff, resumed at this stage); permanent ones, or running out of attempts, skip
 * the thumbnail and move on to the commit. The original is already in R2, so a
 * missing thumbnail only means the grid falls back to the original for this item.
 */
async function runThumbnailStage(assetId: string, convex: ConvexReactClient) {
  try {
    const uploaded = await uploadThumbnail(assetId, convex);
    const job = getJob(assetId)!;
    patch(assetId, {
      thumbnail: uploaded ? { uploaded, attempts: job.thumbnail?.attempts } : { ...job.thumbnail, skipped: true },
      stage: "commit",
    });
  } catch (error) {
    const job = getJob(assetId);
    if (!job) throw error;
    const attempts = (job.thumbnail?.attempts ?? 0) + 1;
    if (isPermanent(error) || attempts >= THUMBNAIL_MAX_ATTEMPTS) {
      console.warn(`[upload-queue] ${assetId} committing without a thumbnail: ${describeUploadError(error)}`);
      if (job.thumbnail?.uri) deleteLocalFile(job.thumbnail.uri);
      patch(assetId, { thumbnail: { skipped: true, attempts }, stage: "commit" });
      return;
    }
    patch(assetId, { thumbnail: { ...job.thumbnail, attempts } });
    throw error;
  }
}

/**
 * Generates (or reuses) the local thumbnail, signs (or reuses) its PUT URL, uploads it.
 * Each piece is checkpointed, so a retry redoes only what's missing. The R2 key is
 * derived from the original's id, so re-uploading after a lost response overwrites
 * the same object. Returns what `createMedia` needs, or `undefined` if already skipped.
 */
async function uploadThumbnail(
  assetId: string,
  convex: ConvexReactClient,
): Promise<ThumbnailState["uploaded"]> {
  const job = getJob(assetId)!;
  const asset = job.asset!;
  const identifier = job.identifier;
  if (identifier?.type !== "image") throw new PermanentUploadError("Missing image identifier.");

  let thumb: ThumbnailState = job.thumbnail ?? {};
  if (thumb.uploaded) return thumb.uploaded;
  if (thumb.skipped) return undefined;
  const save = (next: ThumbnailState) => {
    thumb = next;
    patch(assetId, { thumbnail: next });
  };

  // The cache dir can be purged between attempts (or across an app restart).
  if (!thumb.uri || !thumb.size || !new File(thumb.uri).exists) {
    const generated = await generateThumbnail(asset.uri);
    // New bytes: any earlier signed URL was for a different Content-Length.
    save({ attempts: thumb.attempts, uri: generated.uri, size: generated.size, maxEdge: THUMBNAIL_LONG_EDGE });
  }

  if (!thumb.target || thumb.target.expiresAt <= Date.now()) {
    const { uploadUrl, thumbId, contentType } = await convex.action(api.r2.prepareThumbnailUpload, {
      albumId: job.albumId,
      imageId: identifier.imageId,
      incomingSize: thumb.size!,
    });
    save({ ...thumb, target: { url: uploadUrl, thumbId, contentType, expiresAt: Date.now() + R2_TARGET_TTL_MS } });
  }

  const target = thumb.target!;
  const { status } = await uploadWithStallTimeout(new File(thumb.uri!), target.url, {
    httpMethod: "PUT",
    uploadType: UploadType.BINARY_CONTENT,
    headers: { "Content-Type": target.contentType },
  });
  if (status < 200 || status >= 300) {
    // 4xx other than 408/429: the signature was refused; sign a fresh one next attempt.
    // (A plain Error, not TargetRejectedError: that would restart the whole job.)
    if (!(status === 408 || status === 429 || status >= 500)) save({ ...thumb, target: undefined });
    throw new Error(`Thumbnail upload failed with HTTP ${status}`);
  }

  deleteLocalFile(thumb.uri!);
  return { thumbId: target.thumbId, size: thumb.size!, maxEdge: thumb.maxEdge };
}

async function commitMedia(job: PendingUpload, convex: ConvexReactClient) {
  const asset = job.asset!;
  const identifier = job.identifier!;
  // Convex queues mutations across reconnects; `createMedia` is idempotent per assetId,
  // so a retry after an unacknowledged commit can't create a duplicate row.
  await convex.mutation(api.media.createMedia, {
    albumId: job.albumId,
    assetId: asset.assetId,
    filename: asset.filename,
    identifier,
    // Grid thumbnail, when the thumbnail step produced one (see `runThumbnailStage`).
    thumbnail: job.thumbnail?.uploaded,
    setThumbnail: false,
    // No `status`: the server decides (images ready, videos pending until the Stream webhook).
    size: asset.size,
    dateTaken: asset.dateTaken,
    location: undefined,
  });
}

/**
 * Best effort: tells the backend an upload failed on this device. Failures before the
 * file reaches R2 or Stream are invisible to both otherwise. URLs are stripped (they
 * can be signed, or contain filenames).
 */
function reportFailure(report: {
  albumId: Id<"albums">;
  stage: string;
  error: string;
  final: boolean;
  attempts: number;
  mediaType?: string;
  extension?: string;
  size?: number;
}) {
  if (!client) return;
  client
    .mutation(api.reports.reportUploadFailure, {
      ...report,
      error: report.error.replace(/\b[a-z][a-z0-9+.-]*:\/\/\S+/gi, "<url>"),
      platform: Platform.OS,
      osVersion: String(Platform.Version),
      appVersion: Constants.expoConfig?.version,
    })
    .catch((error) => console.warn("[upload-queue] couldn't report failure", error));
}

/** Reports a photo or video that couldn't be prepared, so never entered the queue. */
export function reportRejectedAsset(albumId: Id<"albums">, error: string, extension?: string) {
  reportFailure({ albumId, stage: "select", error, final: true, attempts: 0, extension });
}

function handleFailure(assetId: string, error: unknown) {
  const job = getJob(assetId);
  if (!job) return;
  const message = describeUploadError(error);

  const report = (final: boolean, attempts: number) => {
    if (job.simulated) return;
    reportFailure({
      albumId: job.albumId,
      stage: job.stage ?? "unknown",
      error: message,
      final,
      attempts,
      mediaType: job.type,
      extension: job.asset?.extension,
      size: job.asset?.size,
    });
  };

  if (error instanceof TargetRejectedError) {
    // Restart from a fresh signed URL; still counts toward the attempt budget.
    patch(assetId, { stage: "prepare", target: undefined });
  }

  if (isPermanent(error)) {
    console.warn(`[upload-queue] ${assetId} failed permanently: ${message}`);
    patch(assetId, { status: "error", error: message, nextAttemptAt: undefined });
    report(true, job.retryCount + 1);
    return;
  }

  const attempts = job.retryCount + 1;
  if (attempts >= MAX_ATTEMPTS) {
    console.warn(`[upload-queue] ${assetId} gave up after ${attempts} attempts: ${message}`);
    patch(assetId, { status: "error", error: message, retryCount: attempts, nextAttemptAt: undefined });
    report(true, attempts);
    return;
  }
  // First failure too: users often close the app long before the last attempt.
  if (attempts === 1 && online) report(false, attempts);

  const delay = backoffDelay(attempts);
  console.warn(`[upload-queue] ${assetId} attempt ${attempts} failed (${message}); retrying in ${delay}ms`);
  patch(assetId, {
    status: "waiting",
    error: message,
    retryCount: attempts,
    nextAttemptAt: Date.now() + delay,
  });
}

function deleteLocalFile(uri: string) {
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch (error) {
    console.warn("[upload-queue] failed to delete local file", error);
  }
}

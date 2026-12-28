import { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import { MEDIA_DELIVERY_BATCH_LIMIT } from "@shutterspace/backend/convex/lib/mediaDelivery";
import { Image } from "expo-image";
import { createBatchCoalescer, type FetchBatch } from "@/src/lib/batchCoalescer";
import {
    getCached,
    getCachedMany,
    removeCache,
    setCacheUntil,
    type CachePurpose,
} from "@/src/hooks/media/use-cache";

/**
 * Unified signed-URL delivery cache.
 *
 * - Sync memory map for zero-frame warm remounts
 * - SQLite persistence with TTL below the 1h Cloudflare signature lifetime
 * - In-flight dedupe + page-level batch fills
 *
 * Docs:
 * - https://docs.expo.dev/versions/latest/sdk/image/
 * - https://docs.expo.dev/versions/latest/sdk/sqlite/
 * - https://developers.cloudflare.com/r2/api/s3/presigned-urls/
 */

export type DeliveryPurpose =
    /** Grid tile: image thumbnail (original for legacy rows) / 360px video still. */
    | "media_thumbnail"
    /** Full-screen viewer: original image / full-size video poster. */
    | "media_full"
    | "album_cover"
    | "video_playback";

export interface DeliveryEntry {
    url: string;
    expiresAt: number;
}

export interface DeliveryBatchItem {
    key: string;
    purpose: DeliveryPurpose;
    url: string;
    expiresAt: number;
    /** Stable expo-image cache key (media id / cover identity). */
    imageCacheKey?: string;
}

type MemoryKey = `${DeliveryPurpose}:${string}`;

const memoryCache = new Map<MemoryKey, DeliveryEntry>();
const inflight = new Map<MemoryKey, Promise<DeliveryEntry | null>>();

/** Refresh before Cloudflare's 1h expiry. */
const SAFETY_MARGIN_MS = 5 * 60 * 1000;

function toMemoryKey(purpose: DeliveryPurpose, key: string): MemoryKey {
    return `${purpose}:${key}`;
}

function isFresh(entry: DeliveryEntry, now = Date.now()): boolean {
    return entry.expiresAt - SAFETY_MARGIN_MS > now;
}

export function getDeliveryUrlSync(
    key: string,
    purpose: DeliveryPurpose,
): string | undefined {
    const entry = memoryCache.get(toMemoryKey(purpose, key));
    if (!entry) return undefined;
    if (!isFresh(entry)) return entry.url; // stale-while-revalidate: still paint
    return entry.url;
}

export function peekDeliveryEntry(
    key: string,
    purpose: DeliveryPurpose,
): DeliveryEntry | undefined {
    return memoryCache.get(toMemoryKey(purpose, key));
}

export function setDeliveryEntry(
    key: string,
    purpose: DeliveryPurpose,
    url: string,
    expiresAt: number,
): void {
    memoryCache.set(toMemoryKey(purpose, key), { url, expiresAt });
    void setCacheUntil(key, url, purpose as CachePurpose, expiresAt).catch((e) => {
        console.warn("Failed to persist delivery URL", e);
    });
}

/**
 * Drop a cached URL from memory immediately and from SQLite asynchronously.
 * Await the result before re-fetching so a disk read can't return the stale row.
 */
export function invalidateDeliveryEntry(
    key: string,
    purpose: DeliveryPurpose,
): Promise<void> {
    memoryCache.delete(toMemoryKey(purpose, key));
    return removeCache(key, purpose as CachePurpose).then(
        () => undefined,
        () => undefined,
    );
}

export async function hydrateDeliveryEntryFromDisk(
    key: string,
    purpose: DeliveryPurpose,
): Promise<DeliveryEntry | null> {
    const memKey = toMemoryKey(purpose, key);
    const existing = memoryCache.get(memKey);
    if (existing && isFresh(existing)) return existing;

    const cached = await getCached(key, purpose as CachePurpose);
    if (!cached) return existing ?? null;

    const entry = { url: cached.url, expiresAt: cached.expiresAt };
    memoryCache.set(memKey, entry);
    return entry;
}

export function applyDeliveryBatch(items: DeliveryBatchItem[]): void {
    for (const item of items) {
        setDeliveryEntry(item.key, item.purpose, item.url, item.expiresAt);
        if (item.imageCacheKey) {
            void Image.prefetch(item.url).catch(() => undefined);
        }
    }
}

export interface EnsureDeliveryOptions {
    /** Skip memory + SQLite and always call the fetcher (e.g. after a load error). */
    force?: boolean;
}

/**
 * Resolve a URL with: memory → SQLite → fetcher, deduping concurrent callers.
 * The in-flight promise is registered synchronously, before any await.
 */
export async function ensureDeliveryUrl(
    key: string,
    purpose: DeliveryPurpose,
    fetcher: () => Promise<DeliveryEntry | null>,
    { force = false }: EnsureDeliveryOptions = {},
): Promise<DeliveryEntry | null> {
    const memKey = toMemoryKey(purpose, key);
    const cached = memoryCache.get(memKey);
    if (!force && cached && isFresh(cached)) return cached;

    const pending = inflight.get(memKey);
    if (pending) return pending;

    const task = (async (): Promise<DeliveryEntry | null> => {
        const disk = force ? null : await hydrateDeliveryEntryFromDisk(key, purpose);
        if (disk && isFresh(disk)) return disk;

        const fresh = await fetcher();
        if (fresh) {
            memoryCache.set(memKey, fresh);
            void setCacheUntil(key, fresh.url, purpose as CachePurpose, fresh.expiresAt);
        }
        return fresh ?? disk;
    })().finally(() => {
        inflight.delete(memKey);
    });

    inflight.set(memKey, task);
    return task;
}

export function mediaThumbnailKey(mediaId: Id<"media"> | string): string {
    return String(mediaId);
}

export function mediaFullKey(mediaId: Id<"media"> | string): string {
    return String(mediaId);
}

/**
 * Which rendition of a media item is being shown:
 * - "grid":   image thumbnail (also what the viewer shows, see `viewerRendition`), small video still
 * - "viewer": full resolution (original image, full-size video poster)
 */
export type MediaDeliveryVariant = "grid" | "viewer";

/**
 * expo-image cache key per rendition, so the viewer never paints a cached grid
 * thumbnail as if it were the full-resolution image (and vice versa). Neither is
 * the bare media id: older builds cached grid-sized video stills under it.
 */
export function mediaImageCacheKey(
    mediaId: Id<"media"> | string,
    variant: MediaDeliveryVariant,
): string {
    return `${mediaId}:${variant === "grid" ? "thumb" : "full"}`;
}

/** `getMediaDeliveryUrls` size arguments for each rendition. */
export function mediaDeliveryArgs(variant: MediaDeliveryVariant): {
    videoThumbnail: "grid" | "full";
    imageVariant: "thumb" | "full";
} {
    return variant === "grid"
        ? { videoThumbnail: "grid", imageVariant: "thumb" }
        : { videoThumbnail: "full", imageVariant: "full" };
}

export function videoPlaybackKey(mediaId: Id<"media"> | string): string {
    return String(mediaId);
}

export function albumCoverCacheKey(
    albumId: Id<"albums"> | string,
    coverIdentity: string,
): string {
    return `${albumId}:${coverIdentity}`;
}

/** Shape returned by `api.mediaDelivery.getMediaDeliveryUrls`. */
export interface MediaDeliveryResult {
    mediaId: Id<"media">;
    url: string;
    expiresAt: number;
}

/**
 * How long a gallery burst waits before one disk read and one signing call.
 * Tiles join synchronously, so this only has to cover the effects from one open.
 */
export const MEDIA_DELIVERY_BATCH_WINDOW_MS = 20;

const createMediaDeliveryCoalescer = () =>
    createBatchCoalescer<Id<"media">, MediaDeliveryResult>({
        getId: (entry) => entry.mediaId,
        maxBatchSize: MEDIA_DELIVERY_BATCH_LIMIT,
        windowMs: MEDIA_DELIVERY_BATCH_WINDOW_MS,
    });

/** Viewer requests sign a different object than grid thumbnails, so they batch alone. */
const mediaFullCoalescer = createMediaDeliveryCoalescer();

interface GridWaiter {
    mediaId: Id<"media">;
    force: boolean;
    fetchBatch: FetchBatch<Id<"media">, MediaDeliveryResult>;
    resolve: (entry: DeliveryEntry | null) => void;
    reject: (reason: unknown) => void;
}

interface GridWindow {
    waiters: GridWaiter[];
    timer: ReturnType<typeof setTimeout>;
}

/**
 * Grid tiles join this window synchronously, before any disk or network await.
 * The flush then does one SQLite read for the whole window and one signing call
 * for whatever that read missed.
 */
const gridWindows = new Map<string, GridWindow>();
const gridInflight = new Map<string, Promise<DeliveryEntry | null>>();

function gridInflightKey(albumId: string, mediaId: string): string {
    return `${albumId}\0${mediaId}`;
}

function resetGridDelivery(): void {
    for (const window of gridWindows.values()) clearTimeout(window.timer);
    gridWindows.clear();
    gridInflight.clear();
}

async function flushGridWindow(waiters: GridWaiter[]): Promise<void> {
    const groups = new Map<string, {
        mediaId: Id<"media">;
        force: boolean;
        fetchBatch: FetchBatch<Id<"media">, MediaDeliveryResult>;
        waiters: GridWaiter[];
    }>();
    for (const waiter of waiters) {
        const id = String(waiter.mediaId);
        const group = groups.get(id);
        if (group) {
            group.force ||= waiter.force;
            group.waiters.push(waiter);
        } else {
            groups.set(id, {
                mediaId: waiter.mediaId,
                force: waiter.force,
                fetchBatch: waiter.fetchBatch,
                waiters: [waiter],
            });
        }
    }

    const resolved = new Map<string, DeliveryEntry | null>();
    const fallback = new Map<string, DeliveryEntry>();
    const needDisk: string[] = [];

    for (const [id, group] of groups) {
        if (group.force) continue;
        const mem = memoryCache.get(toMemoryKey("media_thumbnail", mediaThumbnailKey(id)));
        if (mem && isFresh(mem)) resolved.set(id, mem);
        else needDisk.push(id);
    }

    if (needDisk.length > 0) {
        try {
            const disk = await getCachedMany(needDisk.map(mediaThumbnailKey), "media_thumbnail");
            for (const id of needDisk) {
                const hit = disk.get(mediaThumbnailKey(id));
                if (!hit) continue;
                const entry = { url: hit.url, expiresAt: hit.expiresAt };
                if (isFresh(entry)) {
                    memoryCache.set(toMemoryKey("media_thumbnail", mediaThumbnailKey(id)), entry);
                    resolved.set(id, entry);
                } else {
                    fallback.set(id, entry);
                }
            }
        } catch (error) {
            console.warn("Failed to read thumbnail URL cache", error);
        }
    }

    const needNetwork = [...groups.values()].filter((group) => !resolved.has(String(group.mediaId)));
    if (needNetwork.length > 0) {
        const fetchBatch = needNetwork[0].fetchBatch;
        try {
            for (let offset = 0; offset < needNetwork.length; offset += MEDIA_DELIVERY_BATCH_LIMIT) {
                const chunk = needNetwork.slice(offset, offset + MEDIA_DELIVERY_BATCH_LIMIT);
                const results = await fetchBatch(chunk.map((group) => group.mediaId));
                const byId = new Map(results.map((result) => [String(result.mediaId), result]));
                for (const group of chunk) {
                    const id = String(group.mediaId);
                    const result = byId.get(id);
                    if (result) {
                        setDeliveryEntry(mediaThumbnailKey(id), "media_thumbnail", result.url, result.expiresAt);
                        resolved.set(id, { url: result.url, expiresAt: result.expiresAt });
                    } else {
                        resolved.set(id, fallback.get(id) ?? null);
                    }
                }
            }
        } catch (error) {
            for (const group of needNetwork) {
                const id = String(group.mediaId);
                if (resolved.has(id)) continue;
                const stale = fallback.get(id);
                if (stale) resolved.set(id, stale);
                else for (const waiter of group.waiters) waiter.reject(error);
            }
        }
    }

    for (const [id, group] of groups) {
        if (!resolved.has(id)) continue;
        const entry = resolved.get(id) ?? null;
        for (const waiter of group.waiters) waiter.resolve(entry);
    }
}

function enqueueGridThumbnail(
    albumId: Id<"albums">,
    mediaId: Id<"media">,
    fetchBatch: FetchBatch<Id<"media">, MediaDeliveryResult>,
    force: boolean,
): Promise<DeliveryEntry | null> {
    const inflightKey = gridInflightKey(String(albumId), String(mediaId));
    if (!force) {
        const pending = gridInflight.get(inflightKey);
        if (pending) return pending;
    }

    let resolve!: (entry: DeliveryEntry | null) => void;
    let reject!: (reason: unknown) => void;
    const promise = new Promise<DeliveryEntry | null>((res, rej) => {
        resolve = res;
        reject = rej;
    });

    if (!force) {
        gridInflight.set(inflightKey, promise);
        void promise.finally(() => {
            if (gridInflight.get(inflightKey) === promise) gridInflight.delete(inflightKey);
        });
    }

    const groupKey = String(albumId);
    let window = gridWindows.get(groupKey);
    if (!window) {
        const created: GridWindow = {
            waiters: [],
            timer: setTimeout(() => {
                if (gridWindows.get(groupKey) !== created) return;
                gridWindows.delete(groupKey);
                void flushGridWindow(created.waiters);
            }, MEDIA_DELIVERY_BATCH_WINDOW_MS),
        };
        window = created;
        gridWindows.set(groupKey, created);
    }
    window.waiters.push({ mediaId, force, fetchBatch, resolve, reject });
    return promise;
}

/**
 * Resolve a gallery thumbnail URL. Tiles, inbox rows, and the album prefetch
 * share one in-flight request per media id. A burst joins the batch window
 * synchronously (before SQLite), so a cold open signs once even when disk
 * reads are slow. The viewer uses `resolveMediaFull`, which still reads
 * SQLite one id at a time. `force` skips the disk read and signs again.
 */
export function resolveMediaThumbnail(
    albumId: Id<"albums">,
    mediaId: Id<"media">,
    fetchBatch: FetchBatch<Id<"media">, MediaDeliveryResult>,
    options?: EnsureDeliveryOptions,
): Promise<DeliveryEntry | null> {
    if (!options?.force) {
        const cached = memoryCache.get(toMemoryKey("media_thumbnail", mediaThumbnailKey(mediaId)));
        if (cached && isFresh(cached)) return Promise.resolve(cached);
    }
    return enqueueGridThumbnail(albumId, mediaId, fetchBatch, options?.force ?? false);
}

/**
 * Resolve the full-resolution URL for the viewer (original image, full-size video
 * poster). Same coalescing as `resolveMediaThumbnail`, but its own cache entry and
 * batch, so it never reuses a grid-sized URL.
 */
export function resolveMediaFull(
    albumId: Id<"albums">,
    mediaId: Id<"media">,
    fetchBatch: FetchBatch<Id<"media">, MediaDeliveryResult>,
    options?: EnsureDeliveryOptions,
): Promise<DeliveryEntry | null> {
    return ensureDeliveryUrl(
        mediaFullKey(mediaId),
        "media_full",
        async () => {
            const entry = await mediaFullCoalescer.request(
                String(albumId),
                mediaId,
                fetchBatch,
            );
            return entry ? { url: entry.url, expiresAt: entry.expiresAt } : null;
        },
        options,
    );
}

/** Purpose, cache key and resolver for one rendition of a media item. */
export function mediaDeliveryTarget(mediaId: Id<"media">, variant: MediaDeliveryVariant) {
    return variant === "grid"
        ? { purpose: "media_thumbnail" as const, key: mediaThumbnailKey(mediaId), resolve: resolveMediaThumbnail }
        : { purpose: "media_full" as const, key: mediaFullKey(mediaId), resolve: resolveMediaFull };
}

/**
 * Drops every remembered signed URL (memory only; pair with `clearAllCache()` for SQLite),
 * so media re-resolves fresh URLs from Convex on next view.
 */
export function clearDeliveryMemoryCache(): void {
    memoryCache.clear();
}

/** Test helper. */
export function __resetDeliveryCacheForTests(): void {
    memoryCache.clear();
    inflight.clear();
    mediaFullCoalescer.reset();
    resetGridDelivery();
}

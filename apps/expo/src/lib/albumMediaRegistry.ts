import type { MediaListStatus } from "@/src/hooks/media/use-infinite-media-list";
import type { Media } from "@shutterspace/backend/types/Media";
import type { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import { createContext, useCallback, useContext } from "react";

/** How long an album's media subscription stays live after its screens unmount. */
export const ALBUM_MEDIA_RETAIN_MS = 90_000;
/** Most albums kept subscribed at once (open ones plus recently closed ones). */
export const MAX_RETAINED_ALBUMS = 3;

type Listener = () => void;

interface Entry<T> {
    refCount: number;
    snapshot: T | undefined;
    timer: ReturnType<typeof setTimeout> | undefined;
    /** Set by `fail`; a failed entry is evicted once idle instead of being retained. */
    failed: boolean;
}

/**
 * Keeps album media subscriptions alive briefly after the album route unmounts, so
 * reopening a recent album renders its pages from memory instead of re-reading them.
 *
 * Framework-free bookkeeping: `AlbumMediaRegistryProvider` renders one subscription
 * host per key in `getKeys()`, and hosts write their latest result with `publish`.
 *
 * - `acquire` marks an album in use (and most recently used); the returned function releases it.
 * - When the last user releases, the entry is kept for `retainMs`, then evicted.
 * - Past `maxEntries`, the least recently used idle entries are evicted immediately.
 *   Albums in use are never evicted, so the bound can be exceeded only while more
 *   than `maxEntries` albums are open at once.
 */
export class AlbumMediaRegistry<T> {
    /** Insertion order doubles as recency order: `touch` re-inserts at the end. */
    private readonly entries = new Map<string, Entry<T>>();
    private readonly listeners = new Map<string, Set<Listener>>();
    private readonly keyListeners = new Set<Listener>();
    private keys: readonly string[] = [];

    constructor(
        private readonly retainMs = ALBUM_MEDIA_RETAIN_MS,
        private readonly maxEntries = MAX_RETAINED_ALBUMS,
    ) {}

    acquire(key: string): () => void {
        let entry = this.entries.get(key);
        if (entry) {
            this.entries.delete(key);
        } else {
            entry = { refCount: 0, snapshot: undefined, timer: undefined, failed: false };
        }
        this.entries.set(key, entry);
        entry.refCount += 1;
        if (entry.timer) {
            clearTimeout(entry.timer);
            entry.timer = undefined;
        }
        this.trim();
        this.keysChanged();

        let released = false;
        return () => {
            if (released) return;
            released = true;
            this.release(key, entry);
        };
    }

    /** Latest result for `key`, or undefined before its host has published (or after eviction). */
    getSnapshot(key: string): T | undefined {
        return this.entries.get(key)?.snapshot;
    }

    /** Called by the subscription host. Ignored for keys that were already evicted. */
    publish(key: string, snapshot: T): void {
        const entry = this.entries.get(key);
        if (!entry || entry.snapshot === snapshot) return;
        entry.snapshot = snapshot;
        this.notify(key);
    }

    /** Notified when `key`'s snapshot changes (published or evicted). */
    subscribe(key: string, listener: Listener): () => void {
        const set = this.listeners.get(key) ?? new Set<Listener>();
        this.listeners.set(key, set);
        set.add(listener);
        return () => {
            set.delete(listener);
            if (set.size === 0 && this.listeners.get(key) === set) this.listeners.delete(key);
        };
    }

    /** Albums that currently need a live subscription (stable identity until it changes). */
    getKeys(): readonly string[] {
        return this.keys;
    }

    subscribeKeys(listener: Listener): () => void {
        this.keyListeners.add(listener);
        return () => {
            this.keyListeners.delete(listener);
        };
    }

    /**
     * Called by a subscription host whose query threw (e.g. the album was deleted or
     * access was removed). An idle album is evicted at once, which unmounts its host. An
     * album in use keeps `failed` as its snapshot so the screen can surface the error;
     * it is evicted as soon as that screen releases it.
     */
    fail(key: string, failed: T): void {
        const entry = this.entries.get(key);
        if (!entry) return;
        entry.failed = true;
        if (entry.refCount === 0) {
            this.evict(key);
            this.keysChanged();
            return;
        }
        this.publish(key, failed);
    }

    private release(key: string, entry: Entry<T>): void {
        // The entry may have been evicted and recreated since; only touch the live one.
        if (this.entries.get(key) !== entry) return;
        entry.refCount = Math.max(0, entry.refCount - 1);
        if (entry.refCount > 0) return;
        if (entry.failed) {
            // Never keep a failed subscription warm.
            this.evict(key);
            this.keysChanged();
            return;
        }
        entry.timer = setTimeout(() => {
            entry.timer = undefined;
            if (this.entries.get(key) === entry && entry.refCount === 0) {
                this.evict(key);
                this.keysChanged();
            }
        }, this.retainMs);
        if (this.trim()) this.keysChanged();
    }

    /** Evicts least recently used idle entries past the bound. Returns whether any were evicted. */
    private trim(): boolean {
        let evicted = false;
        while (this.entries.size > this.maxEntries) {
            let oldestIdle: string | undefined;
            for (const [key, entry] of this.entries) {
                if (entry.refCount === 0) {
                    oldestIdle = key;
                    break;
                }
            }
            if (oldestIdle === undefined) break;
            this.evict(oldestIdle);
            evicted = true;
        }
        return evicted;
    }

    private evict(key: string): void {
        const entry = this.entries.get(key);
        if (!entry) return;
        if (entry.timer) clearTimeout(entry.timer);
        this.entries.delete(key);
        if (entry.snapshot !== undefined) this.notify(key);
    }

    private notify(key: string): void {
        const set = this.listeners.get(key);
        if (set) for (const listener of [...set]) listener();
    }

    private keysChanged(): void {
        const next = [...this.entries.keys()].sort();
        if (next.length === this.keys.length && next.every((k, i) => k === this.keys[i])) return;
        this.keys = next;
        for (const listener of this.keyListeners) listener();
    }
}

/** What a subscription host publishes: the `usePaginatedQuery` result for one album. */
export interface AlbumMediaPages {
    results: Media[];
    status: MediaListStatus;
    loadMore: (numItems: number) => void;
    /** Set when the subscription threw; the album screen rethrows it during render. */
    error?: unknown;
}

/**
 * The app-wide registry, provided above the album route. Absent (null) outside the
 * provider, in which case `useInfiniteMediaList` subscribes directly.
 */
export const AlbumMediaRegistryContext = createContext<AlbumMediaRegistry<AlbumMediaPages> | null>(null);

/**
 * Starts an album's media subscription ahead of navigation (e.g. on press-in), so its
 * first page is usually in memory by the time the album screen mounts. The registry
 * retains it like a recently closed album and evicts it if it's never opened.
 */
export function usePrewarmAlbumMedia(): (albumId: Id<"albums">) => void {
    const registry = useContext(AlbumMediaRegistryContext);
    return useCallback(
        (albumId: Id<"albums">) => {
            if (!registry || registry.getSnapshot(albumId) !== undefined) return;
            registry.acquire(albumId)();
        },
        [registry],
    );
}

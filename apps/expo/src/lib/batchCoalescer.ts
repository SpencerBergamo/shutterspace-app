/**
 * Collects ids requested within one batch window (per group) into a single
 * batched fetch. Agnostic to *what* gets fetched: callers supply `fetchBatch`
 * and `getId` maps results back to the requesting ids.
 *
 * - Each id gets a pending promise the moment it is requested, so later
 *   callers for an open-window or in-flight id share it (no new call).
 * - Batches are split into chunks of `maxBatchSize`.
 * - Ids missing from a batch result resolve to `null`; a failed batch rejects
 *   every id in that chunk.
 */

export type FetchBatch<K extends string, R> = (ids: K[]) => Promise<R[]>;

export interface BatchCoalescerOptions<K extends string, R> {
    getId: (result: R) => K;
    maxBatchSize: number;
    /** Delay before flushing an open window. 0 = next macrotask. */
    windowMs?: number;
}

export interface BatchCoalescer<K extends string, R> {
    request(group: string, id: K, fetchBatch: FetchBatch<K, R>): Promise<R | null>;
    /** Test helper: drop pending state. */
    reset(): void;
}

interface Deferred<R> {
    promise: Promise<R | null>;
    resolve: (value: R | null) => void;
    reject: (reason: unknown) => void;
}

interface OpenWindow<K extends string, R> {
    ids: K[];
    fetchBatch: FetchBatch<K, R>;
    timer: ReturnType<typeof setTimeout>;
}

function createDeferred<R>(): Deferred<R> {
    let resolve!: Deferred<R>["resolve"];
    let reject!: Deferred<R>["reject"];
    const promise = new Promise<R | null>((res, rej) => {
        resolve = res;
        reject = rej;
    });
    return { promise, resolve, reject };
}

export function createBatchCoalescer<K extends string, R>({
    getId,
    maxBatchSize,
    windowMs = 0,
}: BatchCoalescerOptions<K, R>): BatchCoalescer<K, R> {
    if (maxBatchSize < 1) throw new Error("maxBatchSize must be >= 1");

    const windows = new Map<string, OpenWindow<K, R>>();
    /** Pending (open window or in flight), keyed by `${group}\u0000${id}`. */
    const pending = new Map<string, Deferred<R>>();

    const pendingKey = (group: string, id: K) => `${group}\u0000${id}`;

    async function runChunk(group: string, ids: K[], fetchBatch: FetchBatch<K, R>) {
        try {
            const results = await fetchBatch(ids);
            const byId = new Map<K, R>();
            for (const result of results) byId.set(getId(result), result);
            for (const id of ids) {
                const key = pendingKey(group, id);
                const deferred = pending.get(key);
                pending.delete(key);
                deferred?.resolve(byId.get(id) ?? null);
            }
        } catch (e) {
            for (const id of ids) {
                const key = pendingKey(group, id);
                const deferred = pending.get(key);
                pending.delete(key);
                deferred?.reject(e);
            }
        }
    }

    function flush(group: string) {
        const window = windows.get(group);
        if (!window) return;
        windows.delete(group);

        for (let i = 0; i < window.ids.length; i += maxBatchSize) {
            void runChunk(group, window.ids.slice(i, i + maxBatchSize), window.fetchBatch);
        }
    }

    return {
        request(group, id, fetchBatch) {
            const key = pendingKey(group, id);
            const existing = pending.get(key);
            if (existing) return existing.promise;

            const deferred = createDeferred<R>();
            pending.set(key, deferred);

            let window = windows.get(group);
            if (!window) {
                window = {
                    ids: [],
                    fetchBatch,
                    timer: setTimeout(() => flush(group), windowMs),
                };
                windows.set(group, window);
            }
            window.ids.push(id);

            return deferred.promise;
        },
        reset() {
            for (const window of windows.values()) clearTimeout(window.timer);
            windows.clear();
            pending.clear();
        },
    };
}

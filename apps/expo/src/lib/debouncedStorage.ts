import type { PersistStorage, StateStorage, StorageValue } from "zustand/middleware";

export interface DebouncedJSONStorage<S> extends PersistStorage<S, Promise<void>> {
    /** Write any pending value now (e.g. when the app is backgrounded). */
    flush: () => Promise<void>;
}

/**
 * A zustand `PersistStorage` that serialises and writes at most once per `delayMs`.
 *
 * `createJSONStorage` runs `JSON.stringify` on every `set`. For a store that changes
 * often (the upload queue patches each entry at every stage) that's a full
 * serialisation of the whole state on the JS thread for each change. Here a burst of
 * changes collapses into one write of the latest value. Call `flush` when the app
 * leaves the foreground so a kill doesn't lose the last `delayMs` of changes.
 */
export function createDebouncedJSONStorage<S>(
    getStorage: () => StateStorage<unknown>,
    delayMs = 500,
): DebouncedJSONStorage<S> {
    const pending = new Map<string, StorageValue<S>>();
    let timer: ReturnType<typeof setTimeout> | undefined;

    const flush = async () => {
        if (timer) {
            clearTimeout(timer);
            timer = undefined;
        }
        const entries = [...pending];
        pending.clear();
        const storage = getStorage();
        await Promise.all(entries.map(([name, value]) => storage.setItem(name, JSON.stringify(value))));
    };

    return {
        getItem: async (name) => {
            if (pending.has(name)) return pending.get(name) ?? null;
            const raw = await getStorage().getItem(name);
            return raw == null ? null : (JSON.parse(raw) as StorageValue<S>);
        },
        setItem: async (name, value) => {
            pending.set(name, value);
            if (!timer) {
                timer = setTimeout(() => {
                    timer = undefined;
                    flush().catch((e) => console.warn("Failed to persist store", e));
                }, delayMs);
            }
        },
        removeItem: async (name) => {
            pending.delete(name);
            await getStorage().removeItem(name);
        },
        flush,
    };
}

import { createDebouncedJSONStorage } from "./debouncedStorage";

function memoryStorage() {
    const data = new Map<string, string>();
    return {
        data,
        getItem: jest.fn(async (name: string) => data.get(name) ?? null),
        setItem: jest.fn(async (name: string, value: string) => {
            data.set(name, value);
        }),
        removeItem: jest.fn(async (name: string) => {
            data.delete(name);
        }),
    };
}

describe("createDebouncedJSONStorage", () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it("collapses a burst of changes into one write of the latest value", async () => {
        const backing = memoryStorage();
        const storage = createDebouncedJSONStorage<{ n: number }>(() => backing, 500);

        for (let n = 1; n <= 20; n++) void storage.setItem("store", { state: { n }, version: 0 });
        expect(backing.setItem).not.toHaveBeenCalled();

        await jest.advanceTimersByTimeAsync(500);

        expect(backing.setItem).toHaveBeenCalledTimes(1);
        expect(JSON.parse(backing.data.get("store")!)).toEqual({ state: { n: 20 }, version: 0 });
    });

    it("writes immediately on flush", async () => {
        const backing = memoryStorage();
        const storage = createDebouncedJSONStorage<{ n: number }>(() => backing, 500);

        void storage.setItem("store", { state: { n: 1 }, version: 0 });
        await storage.flush();

        expect(backing.setItem).toHaveBeenCalledTimes(1);
        await jest.advanceTimersByTimeAsync(500);
        expect(backing.setItem).toHaveBeenCalledTimes(1);
    });

    it("reads back a pending value before it is written", async () => {
        const backing = memoryStorage();
        const storage = createDebouncedJSONStorage<{ n: number }>(() => backing, 500);

        void storage.setItem("store", { state: { n: 7 }, version: 0 });

        await expect(storage.getItem("store")).resolves.toEqual({ state: { n: 7 }, version: 0 });
        expect(backing.getItem).not.toHaveBeenCalled();
    });

    it("drops a pending write when the item is removed", async () => {
        const backing = memoryStorage();
        const storage = createDebouncedJSONStorage<{ n: number }>(() => backing, 500);

        void storage.setItem("store", { state: { n: 1 }, version: 0 });
        await storage.removeItem("store");
        await jest.advanceTimersByTimeAsync(500);

        expect(backing.setItem).not.toHaveBeenCalled();
        expect(backing.removeItem).toHaveBeenCalledWith("store");
    });
});

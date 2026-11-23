import { AlbumMediaRegistry } from "./albumMediaRegistry";

const RETAIN_MS = 90_000;

describe("AlbumMediaRegistry", () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    const make = () => new AlbumMediaRegistry<string>(RETAIN_MS, 3);

    it("keeps a released album's snapshot for the retain window and reuses it", () => {
        const registry = make();
        const release = registry.acquire("a");
        registry.publish("a", "pages-a");
        release();

        jest.advanceTimersByTime(RETAIN_MS - 1);
        expect(registry.getKeys()).toEqual(["a"]);

        // Reopened warm: snapshot is there before any new publish, and the timer is cancelled.
        const releaseAgain = registry.acquire("a");
        expect(registry.getSnapshot("a")).toBe("pages-a");
        jest.advanceTimersByTime(RETAIN_MS * 2);
        expect(registry.getKeys()).toEqual(["a"]);
        releaseAgain();
    });

    it("evicts an idle album once the retain window passes", () => {
        const registry = make();
        const onKeys = jest.fn();
        const onA = jest.fn();
        registry.subscribeKeys(onKeys);
        registry.subscribe("a", onA);

        const release = registry.acquire("a");
        registry.publish("a", "pages-a");
        release();
        onKeys.mockClear();

        jest.advanceTimersByTime(RETAIN_MS);
        expect(registry.getKeys()).toEqual([]);
        expect(registry.getSnapshot("a")).toBeUndefined();
        expect(onKeys).toHaveBeenCalledTimes(1);
        expect(onA).toHaveBeenCalledTimes(2); // publish + eviction
    });

    it("stays live while any user still holds it", () => {
        const registry = make();
        const releaseGrid = registry.acquire("a");
        const releaseOther = registry.acquire("a");
        releaseGrid();
        releaseGrid(); // double release is a no-op
        jest.advanceTimersByTime(RETAIN_MS * 2);
        expect(registry.getKeys()).toEqual(["a"]);
        releaseOther();
        jest.advanceTimersByTime(RETAIN_MS);
        expect(registry.getKeys()).toEqual([]);
    });

    it("bounds retained albums by evicting the least recently used idle one", () => {
        const registry = make();
        for (const key of ["a", "b", "c"]) registry.acquire(key)();
        // Touch "a" so "b" becomes the least recently used.
        registry.acquire("a")();

        registry.acquire("d")();
        expect(registry.getKeys()).toEqual(["a", "c", "d"]);

        registry.acquire("e")();
        expect(registry.getKeys()).toEqual(["a", "d", "e"]);
    });

    it("never evicts albums that are in use", () => {
        const registry = make();
        const releases = ["a", "b", "c", "d"].map((key) => registry.acquire(key));
        expect(registry.getKeys()).toEqual(["a", "b", "c", "d"]);

        // Releasing one while over the bound evicts it straight away.
        releases[1]();
        expect(registry.getKeys()).toEqual(["a", "c", "d"]);
    });

    it("ignores publishes and stale releases for evicted albums", () => {
        const registry = make();
        const staleRelease = registry.acquire("a");
        staleRelease();
        jest.advanceTimersByTime(RETAIN_MS);
        registry.publish("a", "late");
        expect(registry.getSnapshot("a")).toBeUndefined();

        const release = registry.acquire("a");
        staleRelease();
        jest.advanceTimersByTime(RETAIN_MS * 2);
        expect(registry.getKeys()).toEqual(["a"]);
        release();
    });

    it("keeps key list identity stable when only recency changes", () => {
        const registry = make();
        registry.acquire("a");
        registry.acquire("b");
        const keys = registry.getKeys();
        registry.acquire("a");
        expect(registry.getKeys()).toBe(keys);
    });
    it("evicts an idle album immediately when its subscription fails", () => {
        const registry = make();
        const release = registry.acquire("a");
        registry.publish("a", "pages-a");
        release();
        expect(registry.getKeys()).toEqual(["a"]);

        registry.fail("a", "failed-a");
        expect(registry.getKeys()).toEqual([]);
        expect(registry.getSnapshot("a")).toBeUndefined();
    });

    it("surfaces a failure to an album in use, then evicts it on release without retaining", () => {
        const registry = make();
        const onA = jest.fn();
        registry.subscribe("a", onA);
        const release = registry.acquire("a");
        registry.publish("a", "pages-a");
        onA.mockClear();

        registry.fail("a", "failed-a");
        expect(registry.getSnapshot("a")).toBe("failed-a");
        expect(onA).toHaveBeenCalled();
        expect(registry.getKeys()).toEqual(["a"]);

        release();
        expect(registry.getKeys()).toEqual([]);

        // Reopening starts a fresh entry (new host), not the failed one.
        registry.acquire("a");
        expect(registry.getSnapshot("a")).toBeUndefined();
    });
});

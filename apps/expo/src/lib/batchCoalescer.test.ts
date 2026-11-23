import { createBatchCoalescer } from "./batchCoalescer";

interface Row {
    id: string;
    url: string;
}

function setup(maxBatchSize = 60) {
    const coalescer = createBatchCoalescer<string, Row>({
        getId: (r) => r.id,
        maxBatchSize,
    });
    const fetchBatch = jest.fn(async (ids: string[]) =>
        ids.map((id) => ({ id, url: `https://cdn/${id}` })),
    );
    return { coalescer, fetchBatch };
}

describe("createBatchCoalescer", () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it("coalesces N requests in one tick into 1 call", async () => {
        const { coalescer, fetchBatch } = setup();
        const ids = Array.from({ length: 60 }, (_, i) => `m${i}`);
        const promises = ids.map((id) => coalescer.request("album1", id, fetchBatch));

        expect(fetchBatch).not.toHaveBeenCalled();
        jest.runAllTimers();
        const results = await Promise.all(promises);

        expect(fetchBatch).toHaveBeenCalledTimes(1);
        expect(fetchBatch).toHaveBeenCalledWith(ids);
        expect(results.map((r) => r?.url)).toEqual(ids.map((id) => `https://cdn/${id}`));
    });

    it("does not send a new call for an id already in flight", async () => {
        let release!: () => void;
        const fetchBatch = jest.fn(
            (ids: string[]) =>
                new Promise<Row[]>((resolve) => {
                    release = () => resolve(ids.map((id) => ({ id, url: `u:${id}` })));
                }),
        );
        const coalescer = createBatchCoalescer<string, Row>({
            getId: (r) => r.id,
            maxBatchSize: 60,
        });

        const first = coalescer.request("album1", "m1", fetchBatch);
        jest.runAllTimers();
        expect(fetchBatch).toHaveBeenCalledTimes(1);

        // Later tick, same id still in flight.
        const second = coalescer.request("album1", "m1", fetchBatch);
        jest.runAllTimers();
        expect(fetchBatch).toHaveBeenCalledTimes(1);
        expect(second).toBe(first);

        release();
        await expect(first).resolves.toEqual({ id: "m1", url: "u:m1" });
    });

    it("batches new requests in a later tick separately", async () => {
        const { coalescer, fetchBatch } = setup();
        const a = coalescer.request("album1", "m1", fetchBatch);
        jest.runAllTimers();
        await a;

        const b = coalescer.request("album1", "m2", fetchBatch);
        const c = coalescer.request("album1", "m3", fetchBatch);
        jest.runAllTimers();
        await Promise.all([b, c]);

        expect(fetchBatch).toHaveBeenCalledTimes(2);
        expect(fetchBatch).toHaveBeenLastCalledWith(["m2", "m3"]);
    });

    it("splits oversized windows into chunks", async () => {
        const { coalescer, fetchBatch } = setup(2);
        const promises = ["a", "b", "c", "d", "e"].map((id) =>
            coalescer.request("album1", id, fetchBatch),
        );
        jest.runAllTimers();
        await Promise.all(promises);

        expect(fetchBatch.mock.calls.map(([ids]) => ids)).toEqual([
            ["a", "b"],
            ["c", "d"],
            ["e"],
        ]);
    });

    it("keeps groups separate", async () => {
        const { coalescer, fetchBatch } = setup();
        const p1 = coalescer.request("album1", "m1", fetchBatch);
        const p2 = coalescer.request("album2", "m1", fetchBatch);
        jest.runAllTimers();
        await Promise.all([p1, p2]);

        expect(fetchBatch).toHaveBeenCalledTimes(2);
    });

    it("resolves missing ids to null and rejects all ids on failure", async () => {
        const coalescer = createBatchCoalescer<string, Row>({
            getId: (r) => r.id,
            maxBatchSize: 60,
        });
        const partial = jest.fn(async () => [{ id: "m1", url: "u" }]);
        const p1 = coalescer.request("g", "m1", partial);
        const p2 = coalescer.request("g", "m2", partial);
        jest.runAllTimers();
        await expect(p1).resolves.toEqual({ id: "m1", url: "u" });
        await expect(p2).resolves.toBeNull();

        const failing = jest.fn(async () => {
            throw new Error("boom");
        });
        const p3 = coalescer.request("g", "m3", failing);
        const p4 = coalescer.request("g", "m4", failing);
        jest.runAllTimers();
        await expect(p3).rejects.toThrow("boom");
        await expect(p4).rejects.toThrow("boom");

        // Failed ids can be requested again.
        const retry = coalescer.request("g", "m3", partial);
        jest.runAllTimers();
        await expect(retry).resolves.toBeNull();
    });
});

import {
    __resetDeliveryCacheForTests,
    applyDeliveryBatch,
    ensureDeliveryUrl,
    getDeliveryUrlSync,
    invalidateDeliveryEntry,
    mediaDeliveryArgs,
    mediaImageCacheKey,
    resolveMediaFull,
    resolveMediaThumbnail,
    setDeliveryEntry,
} from "./mediaDeliveryCache";

jest.mock("expo-image", () => ({
    Image: {
        prefetch: jest.fn(() => Promise.resolve(true)),
    },
}));

jest.mock("@/src/hooks/media/use-cache", () => ({
    getCached: jest.fn(async () => null),
    setCacheUntil: jest.fn(async () => undefined),
    removeCache: jest.fn(async () => undefined),
}));

describe("mediaDeliveryCache", () => {
    beforeEach(() => {
        __resetDeliveryCacheForTests();
        jest.clearAllMocks();
    });

    it("returns sync URLs after setDeliveryEntry", () => {
        setDeliveryEntry("m1", "media_thumbnail", "https://cdn/a.jpg", Date.now() + 60_000);
        expect(getDeliveryUrlSync("m1", "media_thumbnail")).toBe("https://cdn/a.jpg");
    });

    it("applies a batch into the sync memory cache", () => {
        applyDeliveryBatch([
            {
                key: "m1",
                purpose: "media_thumbnail",
                url: "https://cdn/1.jpg",
                expiresAt: Date.now() + 60_000,
                imageCacheKey: "m1",
            },
            {
                key: "m2",
                purpose: "media_thumbnail",
                url: "https://cdn/2.jpg",
                expiresAt: Date.now() + 60_000,
            },
        ]);

        expect(getDeliveryUrlSync("m1", "media_thumbnail")).toBe("https://cdn/1.jpg");
        expect(getDeliveryUrlSync("m2", "media_thumbnail")).toBe("https://cdn/2.jpg");
    });

    it("dedupes in-flight ensureDeliveryUrl calls", async () => {
        let resolveFetch!: (value: { url: string; expiresAt: number }) => void;
        const fetcher = jest.fn(
            () =>
                new Promise<{ url: string; expiresAt: number } | null>((resolve) => {
                    resolveFetch = resolve;
                }),
        );

        const p1 = ensureDeliveryUrl("m1", "media_thumbnail", fetcher);
        const p2 = ensureDeliveryUrl("m1", "media_thumbnail", fetcher);

        // Allow hydrate-from-disk to settle before the shared fetcher runs.
        await Promise.resolve();
        await Promise.resolve();

        expect(fetcher).toHaveBeenCalledTimes(1);

        resolveFetch({ url: "https://cdn/a.jpg", expiresAt: Date.now() + 60_000 });
        await expect(Promise.all([p1, p2])).resolves.toEqual([
            expect.objectContaining({ url: "https://cdn/a.jpg" }),
            expect.objectContaining({ url: "https://cdn/a.jpg" }),
        ]);
    });

    it("invalidates entries so the next ensure refetches", async () => {
        setDeliveryEntry("m1", "media_thumbnail", "https://cdn/old.jpg", Date.now() + 60_000);
        invalidateDeliveryEntry("m1", "media_thumbnail");
        expect(getDeliveryUrlSync("m1", "media_thumbnail")).toBeUndefined();

        const entry = await ensureDeliveryUrl("m1", "media_thumbnail", async () => ({
            url: "https://cdn/new.jpg",
            expiresAt: Date.now() + 60_000,
        }));

        expect(entry?.url).toBe("https://cdn/new.jpg");
    });

    describe("resolveMediaThumbnail", () => {
        const albumId = "album1" as any;
        const makeFetch = () =>
            jest.fn(async (ids: string[]) =>
                ids.map((mediaId) => ({
                    mediaId: mediaId as any,
                    url: `https://cdn/${mediaId}.jpg`,
                    expiresAt: Date.now() + 60 * 60_000,
                })),
            );

        it("sends one batch for a cold open of 60 tiles plus the album prefetch", async () => {
            const fetchBatch = makeFetch();
            const ids = Array.from({ length: 60 }, (_, i) => `m${i}` as any);

            // Tiles (child effects) first, then the provider prefetch for the same ids.
            const tiles = ids.map((id) => resolveMediaThumbnail(albumId, id, fetchBatch));
            const prefetch = ids.map((id) => resolveMediaThumbnail(albumId, id, fetchBatch));
            const results = await Promise.all([...tiles, ...prefetch]);

            expect(fetchBatch).toHaveBeenCalledTimes(1);
            expect(fetchBatch.mock.calls[0][0]).toHaveLength(60);
            expect(results.every((r) => r?.url.startsWith("https://cdn/"))).toBe(true);
            expect(getDeliveryUrlSync("m0", "media_thumbnail")).toBe("https://cdn/m0.jpg");

            // Warm: no further calls.
            await resolveMediaThumbnail(albumId, ids[0], fetchBatch);
            expect(fetchBatch).toHaveBeenCalledTimes(1);
        });

        it("refetches when forced", async () => {
            const fetchBatch = makeFetch();
            await resolveMediaThumbnail(albumId, "m1" as any, fetchBatch);
            await resolveMediaThumbnail(albumId, "m1" as any, fetchBatch, { force: true });
            expect(fetchBatch).toHaveBeenCalledTimes(2);
        });
    });

    describe("viewer (full) vs grid (thumb)", () => {
        const albumId = "album1" as any;
        const makeFetch = (tag: string) =>
            jest.fn(async (ids: string[]) =>
                ids.map((mediaId) => ({
                    mediaId: mediaId as any,
                    url: `https://cdn/${mediaId}-${tag}.jpg`,
                    expiresAt: Date.now() + 60 * 60_000,
                })),
            );

        it("keeps a separate cache entry: a cached grid URL never satisfies the viewer", async () => {
            const gridFetch = makeFetch("thumb");
            const fullFetch = makeFetch("full");

            expect((await resolveMediaThumbnail(albumId, "m1" as any, gridFetch))?.url).toBe("https://cdn/m1-thumb.jpg");
            expect((await resolveMediaFull(albumId, "m1" as any, fullFetch))?.url).toBe("https://cdn/m1-full.jpg");
            expect(fullFetch).toHaveBeenCalledTimes(1);

            expect(getDeliveryUrlSync("m1", "media_thumbnail")).toBe("https://cdn/m1-thumb.jpg");
            expect(getDeliveryUrlSync("m1", "media_full")).toBe("https://cdn/m1-full.jpg");

            // Both warm now.
            await resolveMediaThumbnail(albumId, "m1" as any, gridFetch);
            await resolveMediaFull(albumId, "m1" as any, fullFetch);
            expect(gridFetch).toHaveBeenCalledTimes(1);
            expect(fullFetch).toHaveBeenCalledTimes(1);
        });

        it("batches viewer and grid requests separately within the same window", async () => {
            const gridFetch = makeFetch("thumb");
            const fullFetch = makeFetch("full");
            await Promise.all([
                resolveMediaThumbnail(albumId, "m1" as any, gridFetch),
                resolveMediaThumbnail(albumId, "m2" as any, gridFetch),
                resolveMediaFull(albumId, "m1" as any, fullFetch),
                resolveMediaFull(albumId, "m3" as any, fullFetch),
            ]);
            expect(gridFetch).toHaveBeenCalledTimes(1);
            expect(gridFetch.mock.calls[0][0]).toEqual(["m1", "m2"]);
            expect(fullFetch).toHaveBeenCalledTimes(1);
            expect(fullFetch.mock.calls[0][0]).toEqual(["m1", "m3"]);
        });

        it("uses distinct expo-image cache keys per rendition", () => {
            expect(mediaImageCacheKey("m1", "grid")).toBe("m1:thumb");
            expect(mediaImageCacheKey("m1", "viewer")).toBe("m1:full");
            // Not the bare id: older builds cached 360px video stills under it.
            expect(mediaImageCacheKey("m1", "viewer")).not.toBe("m1");
        });

        it("asks the backend for the matching sizes", () => {
            expect(mediaDeliveryArgs("grid")).toEqual({ videoThumbnail: "grid", imageVariant: "thumb" });
            expect(mediaDeliveryArgs("viewer")).toEqual({ videoThumbnail: "full", imageVariant: "full" });
        });
    });
});

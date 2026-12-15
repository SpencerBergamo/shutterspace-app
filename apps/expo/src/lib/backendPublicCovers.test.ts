/**
 * Issue #13: album covers served from the public `covers` R2 bucket.
 * Pure backend helpers plus `syncPublicCover` against a fake mutation ctx.
 */
jest.mock("@shutterspace/backend/convex/_generated/api", () => ({
    internal: {
        r2: {
            publishAlbumCover: "r2.publishAlbumCover",
            deletePublicCoverObject: "r2.deletePublicCoverObject",
        },
    },
}));

import { coverCacheKey } from "@shutterspace/backend/convex/lib/albumCover";
import { AlbumCover } from "@shutterspace/backend/types/Album";
import {
    coverSourceChanged,
    isValidPublicCoverKey,
    needsPublicCoverBackfill,
    PUBLIC_COVERS_BASE_URL,
    publicCoverContentType,
    publicCoverObjectKey,
    publicCoverPrefix,
    publicCoverUrl,
    selectPublicCoverSource,
    shouldApplyPublicCover,
} from "@shutterspace/backend/convex/lib/publicCover";
import { PUBLIC_COVER_PUBLISH_DELAY_MS, syncPublicCover } from "@shutterspace/backend/convex/lib/publicCoverSync";
import { Doc, Id } from "@shutterspace/backend/convex/_generated/dataModel";
import { MutationCtx } from "@shutterspace/backend/convex/_generated/server";
import { resolveAlbumCoverSource } from "./albumCoverSource";

const ALBUM = "k57abc123def" as Id<"albums">;
const OTHER_ALBUM = "k57zzz999yyy" as Id<"albums">;
const UUID = "0b8f3c3e-6a51-4c3f-9a52-7d7f1c2b9e10";
const UUID2 = "1c9f4d4f-7b62-4d4f-8b63-8e8f2d3c0f21";

const imageCover = (imageId: string, mediaId?: string): AlbumCover => ({
    type: "image",
    imageId,
    width: 100,
    height: 100,
    mediaId: mediaId as Id<"media"> | undefined,
});
const customCover = (size = 1000): AlbumCover => ({ type: "image", imageId: "cover.jpg", width: 100, height: 100, size });
const videoCover: AlbumCover = { type: "video", videoUid: "abc123", duration: 10, mediaId: "m9" as Id<"media"> };

describe("public cover keys", () => {
    it("mints covers/{albumId}/{uuid}.{ext}", () => {
        const key = publicCoverObjectKey(ALBUM, UUID, "jpg");
        expect(key).toBe(`covers/${ALBUM}/${UUID}.jpg`);
        expect(key.startsWith(publicCoverPrefix(ALBUM))).toBe(true);
        expect(isValidPublicCoverKey(key, ALBUM)).toBe(true);
        expect(publicCoverContentType(key)).toBe("image/jpeg");
        expect(publicCoverContentType(publicCoverObjectKey(ALBUM, UUID, "heic"))).toBe("image/heic");
    });

    it("refuses guessable, foreign, non-image or path-tricking keys", () => {
        expect(() => publicCoverObjectKey(ALBUM, "short", "jpg")).toThrow();
        expect(() => publicCoverObjectKey(ALBUM, UUID, "html")).toThrow();
        expect(() => publicCoverObjectKey(ALBUM, `../${UUID}`, "jpg")).toThrow();
        expect(isValidPublicCoverKey(`covers/${ALBUM}/${UUID}.jpg`, OTHER_ALBUM)).toBe(false);
        expect(isValidPublicCoverKey(`album/${ALBUM}/${UUID}.jpg`)).toBe(false);
        expect(isValidPublicCoverKey(`covers/${ALBUM}/${UUID}.svg`)).toBe(false);
        expect(isValidPublicCoverKey(`covers/${ALBUM}/../${UUID}.jpg`)).toBe(false);
        expect(isValidPublicCoverKey(`/covers/${ALBUM}/${UUID}.jpg`)).toBe(false);
        expect(publicCoverContentType(`covers/${ALBUM}/${UUID}.js`)).toBeNull();
    });

    it("builds the public URL only for keys it would mint", () => {
        const key = `covers/${ALBUM}/${UUID}.jpg`;
        expect(publicCoverUrl(key)).toBe(`https://covers.shutterspace.app/${key}`);
        expect(PUBLIC_COVERS_BASE_URL).toBe("https://covers.shutterspace.app");
        expect(publicCoverUrl(undefined)).toBeNull();
        expect(publicCoverUrl("https://evil.example/x.jpg")).toBeNull();
    });
});

describe("selectPublicCoverSource", () => {
    const media = (overrides: Partial<Doc<"media">> = {}) => ({
        albumId: ALBUM,
        identifier: { type: "image" as const, imageId: `${UUID}.heic`, width: 10, height: 10 },
        thumbId: `${UUID}-thumb.jpg`,
        ...overrides,
    });

    it("prefers the gallery image's thumbnail", () => {
        expect(selectPublicCoverSource(ALBUM, imageCover(`${UUID}.heic`, "m1"), media())).toEqual({
            type: "r2",
            sourceKey: `album/${ALBUM}/${UUID}-thumb.jpg`,
            contentType: "image/jpeg",
            extension: "jpg",
            variant: "thumbnail",
        });
    });

    it("falls back to the original (typed by extension) without a thumbnail", () => {
        expect(selectPublicCoverSource(ALBUM, imageCover(`${UUID}.heic`, "m1"), media({ thumbId: undefined }))).toEqual({
            type: "r2",
            sourceKey: `album/${ALBUM}/${UUID}.heic`,
            contentType: "image/heic",
            extension: "heic",
            variant: "original",
        });
        expect(selectPublicCoverSource(ALBUM, imageCover(`${UUID}.jpeg`), null)).toMatchObject({
            contentType: "image/jpeg",
            extension: "jpg",
            variant: "original",
        });
    });

    it("ignores a thumbnail that isn't the cover image's own", () => {
        // Row from another album, or a row for a different image.
        expect(selectPublicCoverSource(ALBUM, imageCover(`${UUID}.heic`), media({ albumId: OTHER_ALBUM })))
            .toMatchObject({ variant: "original" });
        expect(selectPublicCoverSource(ALBUM, imageCover(`${UUID2}.heic`), media()))
            .toMatchObject({ variant: "original", sourceKey: `album/${ALBUM}/${UUID2}.heic` });
        expect(selectPublicCoverSource(ALBUM, imageCover(`${UUID}.heic`), media({ thumbId: `${UUID2}-thumb.jpg` })))
            .toMatchObject({ variant: "original" });
    });

    it("uses the custom cover.jpg as is", () => {
        expect(selectPublicCoverSource(ALBUM, customCover(), null)).toEqual({
            type: "r2",
            sourceKey: `album/${ALBUM}/cover.jpg`,
            contentType: "image/jpeg",
            extension: "jpg",
            variant: "custom",
        });
    });

    it("uses the Stream poster for videos", () => {
        expect(selectPublicCoverSource(ALBUM, videoCover, null)).toEqual({ type: "stream", videoUid: "abc123" });
    });

    it("publishes nothing for no cover, bad ids or non-image types", () => {
        expect(selectPublicCoverSource(ALBUM, undefined, null)).toBeNull();
        expect(selectPublicCoverSource(ALBUM, imageCover("../../x.jpg"), null)).toBeNull();
        expect(selectPublicCoverSource(ALBUM, imageCover(`${UUID}.html`), null)).toBeNull();
    });
});

describe("coverSourceChanged", () => {
    it("detects a new image, video, or a cleared cover", () => {
        expect(coverSourceChanged(imageCover(`${UUID}.jpg`, "m1"), imageCover(`${UUID2}.jpg`, "m2"))).toBe(true);
        expect(coverSourceChanged(imageCover(`${UUID}.jpg`, "m1"), videoCover)).toBe(true);
        expect(coverSourceChanged(undefined, videoCover)).toBe(true);
        expect(coverSourceChanged(videoCover, undefined)).toBe(true);
    });

    it("skips unchanged covers and a custom cover gaining a gallery link", () => {
        expect(coverSourceChanged(imageCover(`${UUID}.jpg`, "m1"), imageCover(`${UUID}.jpg`, "m1"))).toBe(false);
        expect(coverSourceChanged(undefined, undefined)).toBe(false);
        expect(coverSourceChanged(customCover(), { ...customCover(), mediaId: "m5" as Id<"media"> })).toBe(false);
    });

    it("always republishes when forced (cover.jpg is overwritten in place)", () => {
        expect(coverSourceChanged(customCover(), customCover(), true)).toBe(true);
    });
});

type FakeAlbum = Pick<Doc<"albums">, "cover" | "publicCoverKey" | "publicCoverRevision" | "status" | "isDeleted">;

/** Fake MutationCtx over a single album, recording scheduled functions. */
function fakeCtx(album: FakeAlbum) {
    const scheduled: { fn: string; args: Record<string, unknown> }[] = [];
    const delays: number[] = [];
    const ctx = {
        db: {
            get: async () => album,
            patch: async (_id: string, patch: Partial<FakeAlbum>) => {
                Object.assign(album, patch);
            },
        },
        scheduler: {
            runAfter: async (ms: number, fn: string, args: Record<string, unknown>) => {
                scheduled.push({ fn, args });
                delays.push(ms);
            },
        },
    } as unknown as MutationCtx;
    return { ctx, scheduled, delays };
}

/** Mirrors `albums.finalizePublicCover`. */
function finalize(album: FakeAlbum, revision: number, objectKey: string): boolean {
    if (!isValidPublicCoverKey(objectKey, ALBUM)) return false;
    if (!shouldApplyPublicCover(album, revision)) return false;
    album.publicCoverKey = objectKey;
    return true;
}

async function changeCover(ctx: MutationCtx, album: FakeAlbum, next: AlbumCover | undefined, force = false) {
    const previous = album.cover;
    album.cover = next;
    await syncPublicCover(ctx, ALBUM, previous, { force });
}

describe("syncPublicCover + race guard", () => {
    const keyA = `covers/${ALBUM}/${UUID}.jpg`;
    const keyB = `covers/${ALBUM}/${UUID2}.jpg`;
    const keyC = `covers/${ALBUM}/aaaaaaaa-6a51-4c3f-9a52-7d7f1c2b9e10.jpg`;

    it("bumps the revision, clears and deletes the stale key, schedules a copy", async () => {
        const album: FakeAlbum = { cover: imageCover(`${UUID}.jpg`, "m1"), publicCoverKey: keyA, publicCoverRevision: 3, status: "active" };
        const { ctx, scheduled } = fakeCtx(album);

        await changeCover(ctx, album, imageCover(`${UUID2}.jpg`, "m2"));

        expect(album.publicCoverRevision).toBe(4);
        expect(album.publicCoverKey).toBeUndefined();
        expect(scheduled).toEqual([
            { fn: "r2.deletePublicCoverObject", args: { albumId: ALBUM, objectKey: keyA } },
            { fn: "r2.publishAlbumCover", args: { albumId: ALBUM, revision: 4 } },
        ]);
    });

    it("a batch upload to a dynamic-cover album publishes exactly one copy", async () => {
        const album: FakeAlbum = { cover: undefined, status: "active" };
        const { ctx, scheduled, delays } = fakeCtx(album);

        // Ten commits in a row, each becoming the newest (dynamic) cover.
        for (let i = 0; i < 10; i++) {
            const id = `${String(i).padStart(8, "0")}-6a51-4c3f-9a52-7d7f1c2b9e10`;
            await changeCover(ctx, album, imageCover(`${id}.jpg`, `m${i}` as never));
        }

        const copies = scheduled.filter((s) => s.fn === "r2.publishAlbumCover");
        expect(copies).toHaveLength(10);
        // Every copy is debounced, so they all run after the burst has settled...
        expect(delays.every((ms) => ms === PUBLIC_COVER_PUBLISH_DELAY_MS)).toBe(true);
        // ...when only the newest revision still passes getPublicCoverJob's guard.
        const runnable = copies.filter((c) => shouldApplyPublicCover(album, c.args.revision as number));
        expect(runnable).toEqual([copies[9]]);
    });

    it("does nothing when the cover source didn't change", async () => {
        const album: FakeAlbum = { cover: imageCover(`${UUID}.jpg`, "m1"), publicCoverKey: keyA, publicCoverRevision: 1 };
        const { ctx, scheduled } = fakeCtx(album);
        await changeCover(ctx, album, imageCover(`${UUID}.jpg`, "m1"));
        expect(scheduled).toEqual([]);
        expect(album.publicCoverKey).toBe(keyA);
    });

    it("clearing the cover deletes the public object and schedules no copy", async () => {
        const album: FakeAlbum = { cover: videoCover, publicCoverKey: keyA, publicCoverRevision: 1 };
        const { ctx, scheduled } = fakeCtx(album);
        await changeCover(ctx, album, undefined);
        expect(album.publicCoverKey).toBeUndefined();
        expect(scheduled.map((s) => s.fn)).toEqual(["r2.deletePublicCoverObject"]);
    });

    it("only the latest of two overlapping changes wins, whichever copy finishes first", async () => {
        for (const order of [["first", "second"], ["second", "first"]] as const) {
            const album: FakeAlbum = { cover: undefined, status: "active" };
            const { ctx, scheduled } = fakeCtx(album);

            await changeCover(ctx, album, imageCover(`${UUID}.jpg`, "m1"));
            await changeCover(ctx, album, imageCover(`${UUID2}.jpg`, "m2"));
            const [first, second] = scheduled
                .filter((s) => s.fn === "r2.publishAlbumCover")
                .map((s) => s.args.revision as number);
            expect([first, second]).toEqual([1, 2]);

            const results: Record<string, boolean> = {};
            for (const which of order) {
                results[which] = which === "first" ? finalize(album, first, keyB) : finalize(album, second, keyC);
            }

            expect(results).toEqual({ first: false, second: true });
            expect(album.publicCoverKey).toBe(keyC);
        }
    });

    it("re-uploading a custom cover (same metadata) still republishes", async () => {
        const album: FakeAlbum = { cover: customCover(), publicCoverKey: keyA, publicCoverRevision: 1 };
        const { ctx, scheduled } = fakeCtx(album);
        await changeCover(ctx, album, customCover(), true);
        expect(album.publicCoverRevision).toBe(2);
        expect(scheduled.map((s) => s.fn)).toEqual(["r2.deletePublicCoverObject", "r2.publishAlbumCover"]);
    });

    it("never stores a key on a trashed album or one with no cover", () => {
        expect(shouldApplyPublicCover({ cover: videoCover, status: "trashed" }, 0)).toBe(false);
        expect(shouldApplyPublicCover({ cover: videoCover, isDeleted: true }, 0)).toBe(false);
        expect(shouldApplyPublicCover({ cover: undefined }, 0)).toBe(false);
        expect(shouldApplyPublicCover(null, 0)).toBe(false);
    });
});

describe("backfillPublicCovers idempotency", () => {
    it("selects only non-trashed albums with a cover and no key", () => {
        expect(needsPublicCoverBackfill({ cover: videoCover })).toBe(true);
        expect(needsPublicCoverBackfill({ cover: videoCover, publicCoverKey: `covers/${ALBUM}/${UUID}.jpg` })).toBe(false);
        expect(needsPublicCoverBackfill({ cover: undefined })).toBe(false);
        expect(needsPublicCoverBackfill({ cover: videoCover, status: "trashed" })).toBe(false);
    });

    it("running twice stores exactly one key; the duplicate copy is rejected", () => {
        // Legacy album (no revision): both runs schedule revision 0.
        const album: FakeAlbum = { cover: videoCover, status: "active" };
        const run = () => (needsPublicCoverBackfill(album) ? album.publicCoverRevision ?? 0 : null);

        const job1 = run();
        const job2 = run();
        expect([job1, job2]).toEqual([0, 0]);

        expect(finalize(album, job1!, `covers/${ALBUM}/${UUID}.jpg`)).toBe(true);
        expect(finalize(album, job2!, `covers/${ALBUM}/${UUID2}.jpg`)).toBe(false);
        expect(album.publicCoverKey).toBe(`covers/${ALBUM}/${UUID}.jpg`);

        // A third run after the copy landed schedules nothing.
        expect(run()).toBeNull();
    });
});

describe("client cover source", () => {
    it("builds the public URL with no Convex call when the key exists", () => {
        const key = `covers/${ALBUM}/${UUID}.jpg`;
        expect(resolveAlbumCoverSource(videoCover, key)).toEqual({
            kind: "public",
            url: `https://covers.shutterspace.app/${key}`,
            cacheKey: key,
        });
    });

    it("falls back to the signed action without a (valid) key", () => {
        const cover = imageCover(`${UUID}.jpg`, "m1");
        expect(resolveAlbumCoverSource(cover, undefined)).toEqual({ kind: "signed", identity: coverCacheKey(cover) });
        expect(resolveAlbumCoverSource(cover, "not/a/cover/key.jpg")).toEqual({ kind: "signed", identity: coverCacheKey(cover) });
    });

    it("has nothing to load without a cover", () => {
        expect(resolveAlbumCoverSource(undefined, undefined)).toEqual({ kind: "none" });
    });
});

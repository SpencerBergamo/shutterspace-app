/**
 * Issue #11: grid thumbnails. Pure backend helpers only (no Convex runtime here).
 */
import {
    galleryObjectKeysForMedia,
    isThumbnailObjectId,
    isValidThumbnailId,
    thumbnailObjectId,
} from "@shutterspace/backend/convex/lib/albumCover";
import { selectImageObjectId } from "@shutterspace/backend/convex/lib/mediaDelivery";
import { selectMediaForDelivery } from "@shutterspace/backend/convex/lib/selectMediaForDelivery";
import { mediaStorageBytes } from "@shutterspace/backend/convex/lib/storage";
import {
    needsThumbnailBackfill,
    secretsMatch,
    thumbnailBackfillItem,
} from "@shutterspace/backend/convex/lib/thumbnailBackfill";
import { assertValidSize, MAX_THUMBNAIL_BYTES } from "@shutterspace/backend/convex/lib/uploadPolicy";
import { Doc, Id } from "@shutterspace/backend/convex/_generated/dataModel";

const UUID = "0b8f3c3e-6a51-4c3f-9a52-7d7f1c2b9e10";
const ALBUM = "album1" as Id<"albums">;

describe("thumbnail object ids", () => {
    it("derives <uuid>-thumb.jpg from the original's id, whatever its extension", () => {
        expect(thumbnailObjectId(`${UUID}.heic`)).toBe(`${UUID}-thumb.jpg`);
        expect(thumbnailObjectId(`${UUID}.jpg`)).toBe(`${UUID}-thumb.jpg`);
        expect(isThumbnailObjectId(`${UUID}-thumb.jpg`)).toBe(true);
        expect(isThumbnailObjectId(`${UUID}.jpg`)).toBe(false);
    });

    it("accepts only the derived id for its own original", () => {
        expect(isValidThumbnailId(`${UUID}.heic`, `${UUID}-thumb.jpg`)).toBe(true);
        // Another object in the album (deleting the row would delete it).
        expect(isValidThumbnailId(`${UUID}.heic`, `${UUID}.heic`)).toBe(false);
        expect(isValidThumbnailId(`${UUID}.heic`, `ffffffff-6a51-4c3f-9a52-7d7f1c2b9e10-thumb.jpg`)).toBe(false);
        // Path tricks never reach an R2 key.
        expect(isValidThumbnailId(`${UUID}.heic`, `../${UUID}-thumb.jpg`)).toBe(false);
        expect(isValidThumbnailId(`../x.heic`, `../x-thumb.jpg`)).toBe(false);
        // No thumbnail of a thumbnail.
        expect(isValidThumbnailId(`${UUID}-thumb.jpg`, `${UUID}-thumb-thumb.jpg`)).toBe(false);
    });

    it("caps thumbnail size", () => {
        expect(() => assertValidSize(50_000, MAX_THUMBNAIL_BYTES)).not.toThrow();
        expect(() => assertValidSize(MAX_THUMBNAIL_BYTES + 1, MAX_THUMBNAIL_BYTES)).toThrow();
        expect(() => assertValidSize(0, MAX_THUMBNAIL_BYTES)).toThrow();
    });
});

describe("signing variant", () => {
    const withThumb = { objectId: `${UUID}.heic`, thumbObjectId: `${UUID}-thumb.jpg` };
    const legacy = { objectId: `${UUID}.heic` };

    it("grid ('thumb') signs the thumbnail when one exists", () => {
        expect(selectImageObjectId(withThumb, "thumb")).toBe(`${UUID}-thumb.jpg`);
    });

    it("grid falls back to the original for legacy rows without a thumbnail", () => {
        expect(selectImageObjectId(legacy, "thumb")).toBe(`${UUID}.heic`);
    });

    it("viewer ('full') and older builds (omitted) sign the original", () => {
        expect(selectImageObjectId(withThumb, "full")).toBe(`${UUID}.heic`);
        expect(selectImageObjectId(withThumb, undefined)).toBe(`${UUID}.heic`);
    });
});

describe("selectMediaForDelivery", () => {
    const row = (overrides: Partial<Doc<"media">>): Doc<"media"> => ({
        _id: "m1" as Id<"media">,
        _creationTime: 1,
        albumId: ALBUM,
        createdBy: "p1" as Id<"profiles">,
        assetId: "a1",
        filename: "a1",
        identifier: { type: "image", imageId: `${UUID}.heic`, width: 10, height: 10 },
        status: "ready",
        isDeleted: false,
        ...overrides,
    });

    it("passes the thumbnail id through for image rows that have one", () => {
        const [item] = selectMediaForDelivery(ALBUM, [row({ thumbId: `${UUID}-thumb.jpg` })]);
        expect(item).toMatchObject({ objectId: `${UUID}.heic`, thumbObjectId: `${UUID}-thumb.jpg` });
    });

    it("omits it for legacy rows and ignores a malformed stored id", () => {
        const [legacy] = selectMediaForDelivery(ALBUM, [row({})]);
        expect(legacy).not.toHaveProperty("thumbObjectId");
        const [bad] = selectMediaForDelivery(ALBUM, [row({ thumbId: "other.jpg" })]);
        expect(bad).not.toHaveProperty("thumbObjectId");
    });
});

describe("storage and deletion", () => {
    it("bills only the original for rows committed since thumbnails left the quota", () => {
        expect(
            mediaStorageBytes({ size: 3_000_000, thumbSize: 40_000, thumbExcludedFromUsage: true }),
        ).toBe(3_000_000);
        expect(mediaStorageBytes({ size: 3_000_000 })).toBe(3_000_000);
        expect(mediaStorageBytes({})).toBe(0);
    });

    it("still subtracts the thumbnail for older rows the usage migration hasn't credited", () => {
        // Their commit added size + thumbSize; a delete must remove the same amount.
        expect(mediaStorageBytes({ size: 3_000_000, thumbSize: 40_000 })).toBe(3_040_000);
    });

    it("deletes both R2 objects for an image with a thumbnail, one for legacy rows, none for video", () => {
        const identifier = { type: "image" as const, imageId: `${UUID}.heic`, width: 1, height: 1 };
        expect(galleryObjectKeysForMedia({ albumId: ALBUM, identifier, thumbId: `${UUID}-thumb.jpg` })).toEqual([
            `album/${ALBUM}/${UUID}.heic`,
            `album/${ALBUM}/${UUID}-thumb.jpg`,
        ]);
        expect(galleryObjectKeysForMedia({ albumId: ALBUM, identifier })).toEqual([`album/${ALBUM}/${UUID}.heic`]);
        expect(
            galleryObjectKeysForMedia({
                albumId: ALBUM,
                identifier: { type: "video", videoUid: "v", duration: 1 },
            }),
        ).toEqual([]);
    });
});

describe("thumbnail backfill (1.2.0)", () => {
    const image = { type: "image" as const, imageId: `${UUID}.heic`, width: 1, height: 1 };
    const row = (overrides: Partial<Doc<"media">>): Doc<"media"> => ({
        _id: "m1" as Id<"media">,
        _creationTime: 1,
        albumId: ALBUM,
        createdBy: "p1" as Id<"profiles">,
        assetId: "a1",
        filename: "a1",
        identifier: image,
        status: "ready",
        isDeleted: false,
        ...overrides,
    });

    it("targets live images without a thumbnail, keyed from the server's own ids", () => {
        expect(thumbnailBackfillItem(row({}))).toEqual({
            mediaId: "m1",
            sourceKey: `album/${ALBUM}/${UUID}.heic`,
            thumbKey: `album/${ALBUM}/${UUID}-thumb.jpg`,
            thumbId: `${UUID}-thumb.jpg`,
        });
    });

    it("skips rows that have a thumbnail, are deleted, are videos, or carry a malformed id", () => {
        expect(needsThumbnailBackfill(row({ thumbId: `${UUID}-thumb.jpg` }))).toBe(false);
        expect(needsThumbnailBackfill(row({ isDeleted: true }))).toBe(false);
        expect(needsThumbnailBackfill(row({ identifier: { type: "video", videoUid: "v", duration: 1 } }))).toBe(false);
        expect(needsThumbnailBackfill(row({ identifier: { ...image, imageId: "../x.heic" } }))).toBe(false);
        expect(needsThumbnailBackfill(row({ identifier: { ...image, imageId: `${UUID}-thumb.jpg` } }))).toBe(false);
    });

    it("compares the shared secret exactly", () => {
        expect(secretsMatch("s3cret-value", "s3cret-value")).toBe(true);
        expect(secretsMatch("s3cret-valuE", "s3cret-value")).toBe(false);
        expect(secretsMatch("s3cret", "s3cret-value")).toBe(false);
        expect(secretsMatch(null, "s3cret-value")).toBe(false);
        // Closed when the deployment has no secret configured.
        expect(secretsMatch("anything", undefined)).toBe(false);
        expect(secretsMatch("", "")).toBe(false);
    });
});

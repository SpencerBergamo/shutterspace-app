import type { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import type { Media } from "@shutterspace/backend/types/Media";

jest.mock("@/src/hooks/media/use-media-delivery", () => ({ __esModule: true, default: jest.fn() }));
jest.mock("./failed-video-tile", () => ({ FailedVideoTile: () => null }));
jest.mock("expo-image", () => ({ Image: () => null }));
jest.mock("expo-router", () => ({ Link: () => null }));

import { sameGalleryTileProps } from "./gallery-tile";

const albumId = "album1" as Id<"albums">;

function photo(overrides: Partial<Media> = {}): Media {
    return {
        _id: "m1" as Id<"media">,
        _creationTime: 1,
        albumId,
        createdBy: "p1" as Id<"profiles">,
        assetId: "a1",
        filename: "a1.jpg",
        identifier: { type: "image", imageId: "i1", width: 10, height: 10 },
        status: "ready",
        ...overrides,
    };
}

describe("sameGalleryTileProps", () => {
    it("skips a re-render when a re-delivered row looks the same on the tile", () => {
        // A new object with a changed caption: nothing the tile shows.
        expect(sameGalleryTileProps({ media: photo(), albumId }, { media: photo({ caption: "hi" }), albumId })).toBe(true);
    });

    it("re-renders when what the tile shows changes", () => {
        const base = { media: photo(), albumId };
        expect(sameGalleryTileProps(base, { media: photo({ status: "error" }), albumId })).toBe(false);
        expect(sameGalleryTileProps(base, { media: photo({ thumbId: "t1" }), albumId })).toBe(false);
        expect(sameGalleryTileProps(base, { media: photo({ _id: "m2" as Id<"media"> }), albumId })).toBe(false);
        expect(sameGalleryTileProps(base, { media: photo(), albumId: "album2" as Id<"albums"> })).toBe(false);
    });

    it("compares a video's duration", () => {
        const video = (duration: number) =>
            photo({ identifier: { type: "video", videoUid: "v1", duration } });
        expect(sameGalleryTileProps({ media: video(5), albumId }, { media: video(5), albumId })).toBe(true);
        expect(sameGalleryTileProps({ media: video(5), albumId }, { media: video(6), albumId })).toBe(false);
    });
});

import { missingVideoParts, VIDEO_PART_BYTES, videoPartSizes, videoUploadPollDelay } from "@shutterspace/backend/convex/lib/videoUpload";
import { MAX_VIDEO_BYTES } from "@shutterspace/backend/convex/lib/uploadPolicy";

describe("video upload parts", () => {
    it("cover the file exactly, all but the last equal", () => {
        expect(videoPartSizes(25, 10)).toEqual([10, 10, 5]);
        expect(videoPartSizes(20, 10)).toEqual([10, 10]);
        expect(videoPartSizes(3, 10)).toEqual([3]);
    });

    it("stay within R2's limits for the largest video", () => {
        expect(VIDEO_PART_BYTES).toBeGreaterThanOrEqual(5 * 1024 * 1024);
        expect(videoPartSizes(MAX_VIDEO_BYTES, VIDEO_PART_BYTES).length).toBeLessThan(100);
    });

    it("are missing until R2 has them at the right size", () => {
        expect(missingVideoParts(25, 10, [])).toEqual([0, 1, 2]);
        expect(missingVideoParts(25, 10, [{ partNumber: 3, size: 5 }, { partNumber: 1, size: 9 }])).toEqual([0, 1]);
        expect(missingVideoParts(25, 10, [1, 2, 3].map((n) => ({ partNumber: n, size: n === 3 ? 5 : 10 })))).toEqual([]);
    });

    it("checks often at first, then backs off to hourly", () => {
        expect(videoUploadPollDelay(0)).toBe(60_000);
        expect(videoUploadPollDelay(30 * 60_000)).toBe(3 * 60_000);
        expect(videoUploadPollDelay(5 * 24 * 60 * 60_000)).toBe(60 * 60_000);
    });
});

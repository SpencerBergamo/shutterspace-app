import { assertValidSize, assertValidVideoDuration, MAX_BASIC_VIDEO_BYTES, MAX_IMAGE_BYTES, MAX_VIDEO_BYTES, MAX_VIDEO_SECONDS as BACKEND_MAX_VIDEO_SECONDS } from "@shutterspace/backend/convex/lib/uploadPolicy";
import { streamErrorCode } from "@shutterspace/backend/convex/lib/streamStatus";
import { formatSizeLimit, isVideoTooLong, MAX_SIZE, MAX_VIDEO_SECONDS } from "@/src/utils/mediaHelper";
import { videoFailureMessage } from "./videoFailure";

jest.mock("expo-file-system", () => ({ File: jest.fn() }));
jest.mock("expo-crypto", () => ({ randomUUID: () => "uuid" }));

describe("upload limits", () => {
    it("match between the app and the backend", () => {
        expect(MAX_SIZE.image).toBe(MAX_IMAGE_BYTES);
        expect(MAX_SIZE.video).toBe(MAX_VIDEO_BYTES);
        expect(MAX_VIDEO_SECONDS).toBe(BACKEND_MAX_VIDEO_SECONDS);
        expect(formatSizeLimit("image")).toBe("10 MB");
        expect(formatSizeLimit("video")).toBe("3 GB");
    });

    it("allows a 5:00 video and rejects 5:01, the app never looser than the backend", () => {
        expect(isVideoTooLong(300_900)).toBe(false);
        expect(isVideoTooLong(301_000)).toBe(true);
        expect(isVideoTooLong(undefined)).toBe(false);
        expect(() => assertValidVideoDuration(301_000)).not.toThrow();
        expect(() => assertValidVideoDuration(306_000)).toThrow("5 minutes");
        expect(() => assertValidVideoDuration(undefined)).not.toThrow();
    });

    it("keeps old app builds under Stream's basic-upload ceiling", () => {
        expect(() => assertValidSize(200_000_001, MAX_BASIC_VIDEO_BYTES)).toThrow("max 200 MB");
        expect(() => assertValidSize(3_000_000_001, MAX_VIDEO_BYTES)).toThrow("max 3 GB");
    });
});

describe("Stream helpers", () => {
    it("keeps Stream's reason for a failed video and explains it", () => {
        expect(streamErrorCode({ found: true, state: "error", errorCode: "ERR_NON_VIDEO" })).toBe("ERR_NON_VIDEO");
        expect(streamErrorCode({ found: true, state: "error", errorCode: "" })).toBeUndefined();
        expect(streamErrorCode({ found: false })).toBe("ERR_NOT_FOUND");
        expect(videoFailureMessage({ errorCode: "ERR_DURATION_EXCEED_CONSTRAINT" })).toMatch(/longer than the limit/);
        expect(videoFailureMessage({})).toMatch(/Something went wrong/);
    });
});

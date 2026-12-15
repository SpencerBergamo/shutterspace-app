/**
 * Stream video status sync: the account-wide webhook only reaches one deployment,
 * so the backend polls Stream and an hourly cron settles the rest.
 */
import {
    nextVideoStatusPollDelay,
    resolveStreamVideoStatus,
    VIDEO_STATUS_POLL_DELAYS_MS,
} from "@shutterspace/backend/convex/lib/streamStatus";

describe("resolveStreamVideoStatus", () => {
    it("marks ready videos ready", () => {
        expect(resolveStreamVideoStatus({ found: true, readyToStream: true, state: "inprogress" })).toBe("ready");
        expect(resolveStreamVideoStatus({ found: true, state: "ready" })).toBe("ready");
    });

    it("marks failed or missing videos as errors", () => {
        expect(resolveStreamVideoStatus({ found: true, state: "error" })).toBe("error");
        expect(resolveStreamVideoStatus({ found: false })).toBe("error");
    });

    it("leaves uploading and processing videos pending", () => {
        for (const state of ["pendingupload", "downloading", "queued", "inprogress", undefined]) {
            expect(resolveStreamVideoStatus({ found: true, readyToStream: false, state })).toBeNull();
        }
    });
});

describe("nextVideoStatusPollDelay", () => {
    it("backs off and then stops so the cron takes over", () => {
        const delays = VIDEO_STATUS_POLL_DELAYS_MS.map((_, i) => nextVideoStatusPollDelay(i));
        expect(delays).toEqual([...VIDEO_STATUS_POLL_DELAYS_MS]);
        for (let i = 1; i < delays.length; i++) expect(delays[i]!).toBeGreaterThan(delays[i - 1]!);
        expect(nextVideoStatusPollDelay(VIDEO_STATUS_POLL_DELAYS_MS.length)).toBeNull();
    });
});

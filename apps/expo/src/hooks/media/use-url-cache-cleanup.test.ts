import { cleanupExpiredCache } from "@/src/hooks/media/use-cache";
import {
    __resetUrlCacheCleanupForTests,
    runUrlCacheCleanup,
    URL_CACHE_CLEANUP_INTERVAL_MS,
} from "./use-url-cache-cleanup";

jest.mock("@/src/hooks/media/use-cache", () => ({
    cleanupExpiredCache: jest.fn(async () => 3),
}));

describe("runUrlCacheCleanup", () => {
    beforeEach(() => {
        __resetUrlCacheCleanupForTests();
        jest.clearAllMocks();
    });

    it("removes expired rows and throttles repeat sweeps", async () => {
        const t0 = 1_000_000_000;
        await expect(runUrlCacheCleanup(t0)).resolves.toBe(3);
        await expect(runUrlCacheCleanup(t0 + 1000)).resolves.toBe(0);
        expect(cleanupExpiredCache).toHaveBeenCalledTimes(1);

        await runUrlCacheCleanup(t0 + URL_CACHE_CLEANUP_INTERVAL_MS);
        expect(cleanupExpiredCache).toHaveBeenCalledTimes(2);
    });
});

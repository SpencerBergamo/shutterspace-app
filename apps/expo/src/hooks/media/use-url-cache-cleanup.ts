import { cleanupExpiredCache } from "@/src/hooks/media/use-cache";
import { useEffect } from "react";
import { AppState } from "react-native";

/** Minimum gap between SQLite sweeps. */
export const URL_CACHE_CLEANUP_INTERVAL_MS = 15 * 60 * 1000;

let lastCleanupAt = 0;

/** Delete expired signed-URL rows, at most once per interval. */
export async function runUrlCacheCleanup(now = Date.now()): Promise<number> {
    if (now - lastCleanupAt < URL_CACHE_CLEANUP_INTERVAL_MS) return 0;
    lastCleanupAt = now;
    try {
        return await cleanupExpiredCache();
    } catch (e) {
        console.warn("Failed to clean up expired URL cache", e);
        return 0;
    }
}

/** Test helper. */
export function __resetUrlCacheCleanupForTests(): void {
    lastCleanupAt = 0;
}

/**
 * Sweeps expired rows from the signed-URL SQLite cache on app start and when
 * the app returns to the foreground (throttled). Mount once at the app root.
 */
export function useUrlCacheCleanup(): void {
    useEffect(() => {
        void runUrlCacheCleanup();
        const sub = AppState.addEventListener("change", (state) => {
            if (state === "active") void runUrlCacheCleanup();
        });
        return () => sub.remove();
    }, []);
}

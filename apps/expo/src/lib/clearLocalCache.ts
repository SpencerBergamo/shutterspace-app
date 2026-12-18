import { clearAllCache } from "@/src/hooks/media/use-cache";
import { clearDeliveryMemoryCache } from "@/src/lib/mediaDeliveryCache";
import { Image } from "expo-image";
import { Directory, File, Paths } from "expo-file-system";
import { Platform } from "react-native";

/**
 * "Clear Cache" in Settings: drops media and data loaded from Cloudflare/Convex
 * that the app keeps on this device to load faster. Everything here is re-fetched on demand.
 *
 * Cleared:
 * - expo-image memory + disk caches (photos, thumbnails, album covers, video posters)
 * - Signed Cloudflare delivery URLs, in memory and in SQLite (`file_cache.db`)
 *
 * Deliberately NOT touched. Keep it that way when adding storage:
 * - Auth: Firebase persists the session natively (Keychain / Android storage).
 * - Preferences: appearance (`expo-sqlite/kv-store`), home sort/layout (AsyncStorage),
 *   and future settings like notifications. Store those in kv-store or AsyncStorage, never here.
 * - The upload queue (`media-store` in AsyncStorage) and camera captures waiting to upload
 *   in the cache directory: clearing them would lose the user's unsent photos.
 * - Convex's live query results: in memory only, never written to disk, and authoritative.
 *
 * Videos stream from Cloudflare without a disk cache, so there's nothing else to clear.
 */
export async function clearLocalCache(): Promise<void> {
    clearDeliveryMemoryCache();
    await Promise.all([clearAllCache(), Image.clearDiskCache(), Image.clearMemoryCache()]);
}

/**
 * Where expo-image keeps its disk cache: SDWebImage's default namespace on iOS,
 * Glide's default internal cache on Android (expo-image doesn't override either).
 */
const IMAGE_DISK_CACHE_DIR = Platform.select({
    ios: "com.hackemist.SDImageCache",
    android: "image_manager_disk_cache",
});

/** `file_cache.db` from use-cache.ts; expo-sqlite keeps databases in `<documents>/SQLite`. */
const URL_CACHE_DB_FILES = ["file_cache.db", "file_cache.db-wal", "file_cache.db-shm"];

/**
 * Bytes on disk that `clearLocalCache()` would free. Measures only what it clears,
 * so the number matches what the user gets back. Walks the cache folder synchronously:
 * call it off the first render.
 */
export function getLocalCacheSize(): number {
    let total = 0;

    if (IMAGE_DISK_CACHE_DIR) {
        try {
            const dir = new Directory(Paths.cache, IMAGE_DISK_CACHE_DIR);
            if (dir.exists) total += dir.size ?? 0;
        } catch (error) {
            console.warn("Couldn't measure image cache:", error);
        }
    }

    for (const name of URL_CACHE_DB_FILES) {
        try {
            const file = new File(Paths.document, "SQLite", name);
            if (file.exists) total += file.size;
        } catch {
            // Missing journal files are normal.
        }
    }

    return total;
}

/** "0 KB", "840 KB", "12.4 MB", "1.2 GB": decimal units, like iOS Storage settings. */
export function formatCacheSize(bytes: number): string {
    const units = ["KB", "MB", "GB"];
    let value = bytes / 1000;
    let unit = 0;
    while (value >= 1000 && unit < units.length - 1) {
        value /= 1000;
        unit += 1;
    }
    const rounded = value < 10 && unit > 0 ? value.toFixed(1) : Math.round(value).toString();
    return `${rounded} ${units[unit]}`;
}

import AsyncStorage from "@react-native-async-storage/async-storage";
import Storage from "expo-sqlite/kv-store";
import { Image } from "expo-image";
import { clearAllCache } from "@/src/hooks/media/use-cache";
import { clearLocalCache, formatCacheSize } from "./clearLocalCache";
import { getDeliveryUrlSync, setDeliveryEntry } from "./mediaDeliveryCache";

jest.mock("expo-image", () => ({
    Image: {
        prefetch: jest.fn(() => Promise.resolve(true)),
        clearDiskCache: jest.fn(() => Promise.resolve(true)),
        clearMemoryCache: jest.fn(() => Promise.resolve(true)),
    },
}));

jest.mock("@/src/hooks/media/use-cache", () => ({
    getCached: jest.fn(async () => null),
    setCacheUntil: jest.fn(async () => undefined),
    removeCache: jest.fn(async () => undefined),
    clearAllCache: jest.fn(async () => undefined),
}));

jest.mock("@react-native-async-storage/async-storage", () => ({
    clear: jest.fn(),
    removeItem: jest.fn(),
    multiRemove: jest.fn(),
    setItem: jest.fn(),
}));

describe("clearLocalCache", () => {
    it("clears cached images and signed delivery URLs", async () => {
        setDeliveryEntry("m1", "media_thumbnail", "https://cdn/a.jpg", Date.now() + 60 * 60_000);

        await clearLocalCache();

        expect(Image.clearDiskCache).toHaveBeenCalled();
        expect(Image.clearMemoryCache).toHaveBeenCalled();
        expect(clearAllCache).toHaveBeenCalled();
        expect(getDeliveryUrlSync("m1", "media_thumbnail")).toBeUndefined();
    });

    it("leaves preferences, the upload queue and the appearance setting alone", async () => {
        Storage.setItemSync("appearance.themePreference", "dark");

        await clearLocalCache();

        expect(AsyncStorage.clear).not.toHaveBeenCalled();
        expect(AsyncStorage.removeItem).not.toHaveBeenCalled();
        expect(AsyncStorage.multiRemove).not.toHaveBeenCalled();
        expect(Storage.getItemSync("appearance.themePreference")).toBe("dark");
    });
});

describe("formatCacheSize", () => {
    it.each([
        [0, "0 KB"],
        [400, "0 KB"],
        [840_000, "840 KB"],
        [1_250_000, "1.3 MB"],
        [12_400_000, "12 MB"],
        [392_000_000, "392 MB"],
        [1_200_000_000, "1.2 GB"],
    ])("formats %d bytes as %s", (bytes, expected) => {
        expect(formatCacheSize(bytes)).toBe(expected);
    });
});

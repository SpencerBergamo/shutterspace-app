import * as SQLite from "expo-sqlite";
import { __resetUrlCacheForTests, getCached, getCachedMany, setCache } from "./use-cache";

const mockDb = {
    execAsync: jest.fn(() => Promise.resolve()),
    getFirstAsync: jest.fn((): Promise<unknown> => Promise.resolve(null)),
    getAllAsync: jest.fn((): Promise<unknown[]> => Promise.resolve([])),
    runAsync: jest.fn(() => Promise.resolve({ changes: 0 })),
};

jest.mock("expo-sqlite", () => ({ openDatabaseAsync: jest.fn(() => Promise.resolve(mockDb)) }));

beforeEach(() => {
    jest.clearAllMocks();
    __resetUrlCacheForTests();
});

describe("URL cache database", () => {
    it("opens once for callers that arrive together", async () => {
        await Promise.all([
            getCached("a", "media_thumbnail"),
            getCached("b", "media_thumbnail"),
            setCache("c", "https://example.com/c", "media_full"),
        ]);

        expect(SQLite.openDatabaseAsync).toHaveBeenCalledTimes(1);
        expect(mockDb.execAsync).toHaveBeenCalledTimes(1);
        expect(mockDb.getFirstAsync).toHaveBeenCalledTimes(2);
        expect(mockDb.runAsync).toHaveBeenCalledTimes(1);
    });

    it("tries again after a failed open", async () => {
        jest.mocked(SQLite.openDatabaseAsync).mockRejectedValueOnce(new Error("disk"));
        await expect(getCached("a", "media_thumbnail")).rejects.toThrow("disk");

        await getCached("a", "media_thumbnail");
        expect(SQLite.openDatabaseAsync).toHaveBeenCalledTimes(2);
    });

    it("reads many keys in one query", async () => {
        mockDb.getAllAsync.mockResolvedValueOnce([
            { key: "a", url: "https://cdn/a.jpg", expires_at: 123, purpose: "media_thumbnail" },
        ]);

        const found = await getCachedMany(["a", "b", "a"], "media_thumbnail");

        expect(mockDb.getAllAsync).toHaveBeenCalledTimes(1);
        const [sql, params] = mockDb.getAllAsync.mock.calls[0] as unknown as [string, unknown[]];
        expect(sql).toContain("key IN (?, ?)");
        expect(params[0]).toBe("media_thumbnail");
        expect(params.slice(2)).toEqual(["a", "b"]);
        expect(found.get("a")).toEqual({ url: "https://cdn/a.jpg", expiresAt: 123 });
        expect(found.has("b")).toBe(false);
    });

    it("skips the query when there are no keys", async () => {
        await expect(getCachedMany([], "media_thumbnail")).resolves.toEqual(new Map());
        expect(mockDb.getAllAsync).not.toHaveBeenCalled();
    });
});

import * as SQLite from "expo-sqlite";
import { __resetUrlCacheForTests, getCached, setCache } from "./use-cache";

const mockDb = {
    execAsync: jest.fn(() => Promise.resolve()),
    getFirstAsync: jest.fn((): Promise<unknown> => Promise.resolve(null)),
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
});

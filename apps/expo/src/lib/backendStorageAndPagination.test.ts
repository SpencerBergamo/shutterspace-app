/**
 * Issue #12: storage counter off `profiles` and full media pages.
 * Pure helpers only (no Convex runtime in this test setup).
 */
import { liveMediaInAlbum } from "@shutterspace/backend/convex/lib/mediaPagination";
import {
    adjustStorageUsed,
    applyStorageDelta,
    DEFAULT_STORAGE_LIMIT_BYTES,
    resolveBytesUsed,
    storageLimit,
    wouldExceedQuota,
} from "@shutterspace/backend/convex/lib/storage";
import { Id } from "@shutterspace/backend/convex/_generated/dataModel";

describe("storage accounting", () => {
    it("reads the storageUsage row when present, ignoring the legacy profile field", () => {
        expect(resolveBytesUsed({ bytesUsed: 10 }, { storageUsedBytes: 999 })).toBe(10);
        expect(resolveBytesUsed({ bytesUsed: 0 }, { storageUsedBytes: 999 })).toBe(0);
    });

    it("falls back to the legacy profile field before the migration runs", () => {
        expect(resolveBytesUsed(null, { storageUsedBytes: 500 })).toBe(500);
        expect(resolveBytesUsed(null, {})).toBe(0);
    });

    it("clamps adjustments at zero", () => {
        expect(applyStorageDelta(100, 50)).toBe(150);
        expect(applyStorageDelta(100, -40)).toBe(60);
        expect(applyStorageDelta(100, -400)).toBe(0);
    });

    it("enforces the quota against the resolved usage", () => {
        const limit = storageLimit({});
        expect(limit).toBe(DEFAULT_STORAGE_LIMIT_BYTES);
        expect(wouldExceedQuota(limit - 10, limit, 10)).toBe(false);
        expect(wouldExceedQuota(limit - 10, limit, 11)).toBe(true);
        // Legacy-only profile at its cap is still blocked before the migration.
        const legacyUsed = resolveBytesUsed(null, { storageUsedBytes: 100 });
        expect(wouldExceedQuota(legacyUsed, storageLimit({ storageLimitBytes: 100 }), 1)).toBe(true);
    });

    describe("adjustStorageUsed (upload/delete path)", () => {
        function fakeCtx(row: { _id: string; bytesUsed: number } | null) {
            const writes: { op: string; target: string; value: unknown }[] = [];
            const ctx = {
                db: {
                    query: () => ({ withIndex: () => ({ unique: async () => row }) }),
                    get: async () => ({ _id: "p1", storageUsedBytes: 40 }),
                    patch: async (id: string, value: unknown) => {
                        writes.push({ op: "patch", target: id, value });
                    },
                    insert: async (table: string, value: unknown) => {
                        writes.push({ op: "insert", target: table, value });
                    },
                },
            };
            return { ctx: ctx as never, writes };
        }

        it("patches only the storageUsage row, never the profile", async () => {
            const { ctx, writes } = fakeCtx({ _id: "su1", bytesUsed: 100 });
            await adjustStorageUsed(ctx, "p1" as Id<"profiles">, 25);
            expect(writes).toEqual([{ op: "patch", target: "su1", value: { bytesUsed: 125 } }]);
        });

        it("creates the storageUsage row from legacy usage instead of patching the profile", async () => {
            const { ctx, writes } = fakeCtx(null);
            await adjustStorageUsed(ctx, "p1" as Id<"profiles">, 10);
            expect(writes).toEqual([
                { op: "insert", target: "storageUsage", value: { profileId: "p1", bytesUsed: 50 } },
            ]);
        });
    });
});

/**
 * Minimal model of a Convex index scan over `[albumId, isDeleted, _creationTime]`.
 * Convex sorts a missing field (undefined) before every other value, and
 * `false` before `true`.
 */
type Row = { _id: string; albumId: string; isDeleted?: boolean; _creationTime: number };

function rankIsDeleted(v: boolean | undefined): number {
    return v === undefined ? 0 : v ? 2 : 1;
}

function scanDesc(rows: Row[], albumId: string) {
    let eqAlbum: string | undefined;
    let ltIsDeleted: boolean | undefined;
    const builder = {
        eq(field: "albumId", value: Id<"albums">) {
            expect(field).toBe("albumId");
            eqAlbum = value;
            return {
                lt(f: "isDeleted", v: boolean) {
                    expect(f).toBe("isDeleted");
                    ltIsDeleted = v;
                    return "range" as const;
                },
            };
        },
    };
    liveMediaInAlbum(albumId as Id<"albums">)(builder);
    expect(eqAlbum).toBe(albumId);
    expect(ltIsDeleted).toBe(true);

    return rows
        .filter((r) => r.albumId === eqAlbum)
        .filter((r) => rankIsDeleted(r.isDeleted) < rankIsDeleted(ltIsDeleted))
        .sort(
            (a, b) =>
                rankIsDeleted(b.isDeleted) - rankIsDeleted(a.isDeleted) ||
                b._creationTime - a._creationTime,
        );
}

function paginate<T>(sorted: T[], numItems: number): T[][] {
    const pages: T[][] = [];
    for (let i = 0; i < sorted.length; i += numItems) pages.push(sorted.slice(i, i + numItems));
    return pages;
}

describe("paginateMedia index range", () => {
    const album = "album1";

    it("returns full pages when deleted rows are interleaved", () => {
        const rows: Row[] = [];
        for (let t = 1; t <= 20; t++) {
            rows.push({ _id: `m${t}`, albumId: album, isDeleted: t % 3 === 0, _creationTime: t });
        }
        rows.push({ _id: "other", albumId: "album2", isDeleted: false, _creationTime: 99 });

        const live = scanDesc(rows, album);
        const pages = paginate(live, 5);
        // 20 rows, 6 deleted → 14 live → 5, 5, 4.
        expect(pages.map((p) => p.length)).toEqual([5, 5, 4]);
        expect(live.some((r) => r.isDeleted)).toBe(false);
        expect(live.some((r) => r.albumId !== album)).toBe(false);
        // Newest first, same as the previous by_albumId desc ordering.
        const times = live.map((r) => r._creationTime);
        expect(times).toEqual([...times].sort((a, b) => b - a));
    });

    it("includes legacy rows with isDeleted undefined", () => {
        const rows: Row[] = [
            { _id: "legacy", albumId: album, _creationTime: 1 },
            { _id: "new", albumId: album, isDeleted: false, _creationTime: 2 },
            { _id: "gone", albumId: album, isDeleted: true, _creationTime: 3 },
        ];
        expect(scanDesc(rows, album).map((r) => r._id)).toEqual(["new", "legacy"]);
    });
});

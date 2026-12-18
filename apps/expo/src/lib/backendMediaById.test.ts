/**
 * Issue #14: authorization for `media.getMediaById` (deep links into the viewer).
 * Exercises `getAlbumMediaById` against an in-memory stand-in for the query ctx.
 */
import { getAlbumMediaById } from "@shutterspace/backend/convex/lib/mediaById";
import { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import { QueryCtx } from "@shutterspace/backend/convex/_generated/server";

type Doc = { _id: string; [field: string]: unknown };
type Tables = Record<string, Doc[]>;

/** Just enough of `ctx` for the auth helpers: `db.get`, equality index lookups, `auth`. */
function fakeCtx(tables: Tables, firebaseUID: string | null): QueryCtx {
    const all = () => Object.values(tables).flat();
    const db = {
        get: async (id: string) => all().find((doc) => doc._id === id) ?? null,
        query: (table: string) => ({
            withIndex: (_index: string, range: (q: unknown) => unknown) => {
                const filters: [string, unknown][] = [];
                const q = {
                    eq(field: string, value: unknown) {
                        filters.push([field, value]);
                        return q;
                    },
                };
                range(q);
                const rows = (tables[table] ?? []).filter((row) =>
                    filters.every(([field, value]) => row[field] === value),
                );
                return { first: async () => rows[0] ?? null };
            },
        }),
    };
    const auth = {
        getUserIdentity: async () => (firebaseUID ? { user_id: firebaseUID } : null),
    };
    return { db, auth } as unknown as QueryCtx;
}

const ALBUM = "album_a" as Id<"albums">;
const OTHER_ALBUM = "album_b" as Id<"albums">;
const media = (id: string, albumId: string, extra: Partial<Doc> = {}): Doc => ({
    _id: id,
    albumId,
    status: "ready",
    isDeleted: false,
    ...extra,
});

function world(): Tables {
    return {
        profiles: [
            { _id: "p_host", firebaseUID: "uid_host" },
            { _id: "p_member", firebaseUID: "uid_member" },
            { _id: "p_pending", firebaseUID: "uid_pending" },
            { _id: "p_outsider", firebaseUID: "uid_outsider" },
        ],
        albums: [
            { _id: ALBUM, hostId: "p_host", status: "active" },
            { _id: OTHER_ALBUM, hostId: "p_outsider", status: "active" },
        ],
        albumMembers: [
            { _id: "am1", albumId: ALBUM, profileId: "p_member", role: "member", status: "active" },
            { _id: "am2", albumId: ALBUM, profileId: "p_pending", role: "member", status: "pending" },
        ],
        media: [
            media("m_live", ALBUM),
            media("m_legacy", ALBUM, { isDeleted: undefined }),
            media("m_deleted", ALBUM, { isDeleted: true }),
            media("m_other", OTHER_ALBUM),
        ],
    };
}

const get = (uid: string | null, mediaId: string, tables = world(), albumId = ALBUM) =>
    getAlbumMediaById(fakeCtx(tables, uid), albumId, mediaId as Id<"media">);

describe("getAlbumMediaById", () => {
    it("returns the item to an active member and to the Host", async () => {
        await expect(get("uid_member", "m_live")).resolves.toMatchObject({ _id: "m_live" });
        await expect(get("uid_host", "m_live")).resolves.toMatchObject({ _id: "m_live" });
    });

    it("treats legacy rows without isDeleted as live", async () => {
        await expect(get("uid_member", "m_legacy")).resolves.toMatchObject({ _id: "m_legacy" });
    });

    it("rejects another album's media", async () => {
        // A member of this album can't reach media in an album they don't belong to.
        await expect(get("uid_member", "m_other")).resolves.toBeNull();
        // Asking through an album they don't belong to fails membership first.
        await expect(get("uid_outsider", "m_other")).rejects.toThrow("not a member");
        // Through an album they do belong to, this album's media still doesn't resolve.
        await expect(get("uid_outsider", "m_live", world(), OTHER_ALBUM)).resolves.toBeNull();
    });

    it("rejects non-members and pending members", async () => {
        await expect(get("uid_outsider", "m_live")).rejects.toThrow("not a member");
        await expect(get("uid_pending", "m_live")).rejects.toThrow("not a member");
    });

    it("rejects signed-out callers", async () => {
        await expect(get(null, "m_live")).rejects.toThrow("Not Authenticated");
    });

    it("returns null for soft-deleted and missing media", async () => {
        await expect(get("uid_member", "m_deleted")).resolves.toBeNull();
        await expect(get("uid_member", "m_missing")).resolves.toBeNull();
    });

    it("still serves media from a trashed album during its deletion notice (ADR-0005)", async () => {
        const tables = world();
        tables.albums[0] = { ...tables.albums[0], status: "trashed" };
        await expect(get("uid_member", "m_live", tables)).resolves.toMatchObject({ _id: "m_live" });
    });
});

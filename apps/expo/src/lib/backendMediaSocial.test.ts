/**
 * Likes & comments (ADR-0004): who may see and act on a media item's social
 * data, and what `comment.getMediaComments` returns. Exercises the helpers in
 * `convex/lib/mediaSocial` against an in-memory stand-in for the query ctx.
 */
import {
    canDeleteComment,
    getMediaSocialAccess,
    listMediaComments,
    requireMediaSocialAccess,
} from "@shutterspace/backend/convex/lib/mediaSocial";
import { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import { QueryCtx } from "@shutterspace/backend/convex/_generated/server";

type Doc = { _id: string; [field: string]: unknown };
type Tables = Record<string, Doc[]>;

/** Just enough of `ctx`: `db.get`, equality index lookups with order/first/collect, `auth`. */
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
                let rows = (tables[table] ?? []).filter((row) =>
                    filters.every(([field, value]) => row[field] === value),
                );
                const result = {
                    order(direction: "asc" | "desc") {
                        rows = [...rows].sort((a, b) => Number(a.createdAt) - Number(b.createdAt));
                        if (direction === "desc") rows.reverse();
                        return result;
                    },
                    first: async () => rows[0] ?? null,
                    collect: async () => rows,
                };
                return result;
            },
        }),
    };
    const auth = {
        getUserIdentity: async () => (firebaseUID ? { user_id: firebaseUID } : null),
    };
    return { db, auth } as unknown as QueryCtx;
}

const ALBUM = "album_a";
const MEDIA = "m_live" as Id<"media">;

function world(): Tables {
    return {
        profiles: [
            { _id: "p_host", firebaseUID: "uid_host", nickname: "Hana" },
            { _id: "p_mod", firebaseUID: "uid_mod", nickname: "Mo" },
            { _id: "p_member", firebaseUID: "uid_member", nickname: "Mel", avatarKey: "avatars/p_member.jpg" },
            { _id: "p_other", firebaseUID: "uid_other", nickname: "Ola" },
            { _id: "p_pending", firebaseUID: "uid_pending", nickname: "Pat" },
            { _id: "p_outsider", firebaseUID: "uid_outsider", nickname: "Oz" },
            { _id: "p_gone", firebaseUID: "uid_gone", nickname: "Gus", isDeleted: true },
        ],
        albums: [
            { _id: ALBUM, hostId: "p_host", status: "active" },
            { _id: "album_archived", hostId: "p_host", status: "archived" },
            { _id: "album_trashed", hostId: "p_host", status: "trashed" },
        ],
        albumMembers: [
            { _id: "am1", albumId: ALBUM, profileId: "p_mod", role: "moderator", status: "active" },
            { _id: "am2", albumId: ALBUM, profileId: "p_member", role: "member", status: "active" },
            { _id: "am3", albumId: ALBUM, profileId: "p_other", role: "member", status: "active" },
            { _id: "am4", albumId: ALBUM, profileId: "p_pending", role: "member", status: "pending" },
            { _id: "am5", albumId: "album_archived", profileId: "p_member", role: "member", status: "active" },
            { _id: "am6", albumId: "album_trashed", profileId: "p_member", role: "member", status: "active" },
        ],
        media: [
            { _id: MEDIA, albumId: ALBUM },
            { _id: "m_archived", albumId: "album_archived" },
            { _id: "m_trashed", albumId: "album_trashed" },
            { _id: "m_soft_deleted", albumId: ALBUM, isDeleted: true },
        ],
        comments: [
            { _id: "c2", mediaId: MEDIA, createdBy: "p_other", text: "second", createdAt: 2 },
            { _id: "c1", mediaId: MEDIA, createdBy: "p_member", text: "first", createdAt: 1 },
            { _id: "c3", mediaId: MEDIA, createdBy: "p_gone", text: "ghost", createdAt: 3, parentCommentId: "c1" },
            { _id: "c_elsewhere", mediaId: "m_archived", createdBy: "p_member", text: "x", createdAt: 1 },
        ],
    };
}

const access = (uid: string | null, mediaId: string = MEDIA) =>
    getMediaSocialAccess(fakeCtx(world(), uid), mediaId as Id<"media">);

describe("getMediaSocialAccess", () => {
    it("lets the Host and active members in, with their role", async () => {
        await expect(access("uid_host")).resolves.toMatchObject({ role: "host" });
        await expect(access("uid_mod")).resolves.toMatchObject({ role: "moderator" });
        await expect(access("uid_member")).resolves.toMatchObject({ role: "member" });
    });

    it("keeps pending members, outsiders and signed-out callers out", async () => {
        await expect(access("uid_pending")).resolves.toBeNull();
        await expect(access("uid_outsider")).resolves.toBeNull();
        await expect(access(null)).resolves.toBeNull();
    });

    it("stays social in archived albums but not trashed ones", async () => {
        await expect(access("uid_member", "m_archived")).resolves.toMatchObject({ role: "member" });
        await expect(access("uid_member", "m_trashed")).resolves.toBeNull();
    });

    it("treats missing or soft-deleted media as unavailable", async () => {
        await expect(access("uid_member", "m_missing")).resolves.toBeNull();
        await expect(access("uid_member", "m_soft_deleted")).resolves.toBeNull();
    });
});

describe("requireMediaSocialAccess", () => {
    it("throws a membership error for outsiders and pending members", async () => {
        const ctx = (uid: string) => fakeCtx(world(), uid);
        await expect(requireMediaSocialAccess(ctx("uid_outsider"), MEDIA)).rejects.toMatchObject({
            data: "You are not a member of this album",
        });
        await expect(requireMediaSocialAccess(ctx("uid_pending"), MEDIA)).rejects.toMatchObject({
            data: "You are not a member of this album",
        });
    });

    it("throws for trashed albums and missing media", async () => {
        const ctx = fakeCtx(world(), "uid_member");
        await expect(requireMediaSocialAccess(ctx, "m_trashed" as Id<"media">)).rejects.toMatchObject({
            data: "Album not found",
        });
        await expect(requireMediaSocialAccess(ctx, "m_missing" as Id<"media">)).rejects.toMatchObject({
            data: "Media not found",
        });
    });
});

describe("canDeleteComment", () => {
    const comment = { createdBy: "p_member" as Id<"profiles"> };
    const as = (profileId: string, role: "host" | "moderator" | "member") => ({
        profile: { _id: profileId } as never,
        role,
    });

    it("lets the author delete their own comment", () => {
        expect(canDeleteComment(comment, as("p_member", "member"))).toBe(true);
    });

    it("lets a Moderator or the Host delete anyone's comment", () => {
        expect(canDeleteComment(comment, as("p_mod", "moderator"))).toBe(true);
        expect(canDeleteComment(comment, as("p_host", "host"))).toBe(true);
    });

    it("doesn't let another member delete it", () => {
        expect(canDeleteComment(comment, as("p_other", "member"))).toBe(false);
    });
});

describe("listMediaComments", () => {
    const list = (uid: string | null) => listMediaComments(fakeCtx(world(), uid), MEDIA);

    it("returns this media's comments oldest first, with authors", async () => {
        const comments = await list("uid_member");
        expect(comments?.map((c) => c._id)).toEqual(["c1", "c2", "c3"]);
        expect(comments?.[0]).toMatchObject({
            text: "first",
            author: { _id: "p_member", nickname: "Mel", avatarKey: "avatars/p_member.jpg" },
        });
        expect(comments?.[2]).toMatchObject({ parentCommentId: "c1" });
    });

    it("hides deleted authors' profiles", async () => {
        const comments = await list("uid_member");
        expect(comments?.find((c) => c._id === "c3")?.author).toBeNull();
    });

    it("marks which comments the caller may delete", async () => {
        const asMember = await list("uid_member");
        expect(Object.fromEntries(asMember!.map((c) => [c._id, c.canDelete]))).toEqual({
            c1: true,
            c2: false,
            c3: false,
        });
        const asModerator = await list("uid_mod");
        expect(asModerator!.every((c) => c.canDelete)).toBe(true);
    });

    it("returns null to non-members instead of leaking comments", async () => {
        await expect(list("uid_outsider")).resolves.toBeNull();
        await expect(list("uid_pending")).resolves.toBeNull();
        await expect(list(null)).resolves.toBeNull();
    });
});

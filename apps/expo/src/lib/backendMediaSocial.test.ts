/**
 * Likes & comments (ADR-0004): who may see and act on a media item's social
 * data, and what `comment.getMediaComments` returns. Exercises the helpers in
 * `convex/lib/mediaSocial` against an in-memory stand-in for the query ctx.
 */
import {
    canDeleteComment,
    canDeleteMedia,
    canEditCaption,
    canMoveMedia,
    canReportMedia,
    getMediaSocialAccess,
    listMediaComments,
    requireMediaSocialAccess,
    summarizeReactions,
} from "@shutterspace/backend/convex/lib/mediaSocial";
import { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import { isReactionEmoji } from "@shutterspace/backend/types/Reaction";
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

    it("stays readable in archived and trashed albums (ADR-0005)", async () => {
        await expect(access("uid_member", "m_archived")).resolves.toMatchObject({ role: "member" });
        await expect(access("uid_member", "m_trashed")).resolves.toMatchObject({ role: "member" });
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
            data: "This album is scheduled for deletion",
        });
        await expect(requireMediaSocialAccess(ctx, "m_missing" as Id<"media">)).rejects.toMatchObject({
            data: "Media not found",
        });
    });
});

describe("requireMediaSocialAccess with allowTrashed", () => {
    it("lets removals through in a trashed album", async () => {
        const ctx = fakeCtx(world(), "uid_member");
        await expect(
            requireMediaSocialAccess(ctx, "m_trashed" as Id<"media">, { allowTrashed: true }),
        ).resolves.toMatchObject({ role: "member" });
    });

    it("still requires membership", async () => {
        const ctx = fakeCtx(world(), "uid_outsider");
        await expect(
            requireMediaSocialAccess(ctx, "m_trashed" as Id<"media">, { allowTrashed: true }),
        ).rejects.toMatchObject({ data: "You are not a member of this album" });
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

describe("media permissions", () => {
    // Who uploaded what, from the viewer's point of view.
    const world2 = (): Tables => {
        const t = world();
        t.media.push(
            { _id: "m_by_member", albumId: ALBUM, createdBy: "p_member", status: "ready" },
            { _id: "m_by_host", albumId: ALBUM, createdBy: "p_host", status: "ready" },
            { _id: "m_by_mod", albumId: ALBUM, createdBy: "p_mod", status: "ready" },
            { _id: "m_uploading", albumId: ALBUM, createdBy: "p_member", status: "pending" },
        );
        return t;
    };
    const perms = async (uid: string, mediaId: string) => {
        const access = await getMediaSocialAccess(fakeCtx(world2(), uid), mediaId as Id<"media">);
        if (!access) throw new Error("no access");
        return {
            delete: canDeleteMedia(access),
            caption: canEditCaption(access),
            move: canMoveMedia(access),
            report: canReportMedia(access),
        };
    };

    it("lets the uploader do everything but flag their own upload", async () => {
        await expect(perms("uid_member", "m_by_member")).resolves.toEqual({
            delete: true, caption: true, move: true, report: false,
        });
    });

    it("lets the Host delete and caption others' media, but not move it", async () => {
        await expect(perms("uid_host", "m_by_member")).resolves.toEqual({
            delete: true, caption: true, move: false, report: true,
        });
    });

    it("lets a Moderator delete non-Host media only, and never caption it", async () => {
        await expect(perms("uid_mod", "m_by_member")).resolves.toMatchObject({ delete: true, caption: false });
        await expect(perms("uid_mod", "m_by_host")).resolves.toMatchObject({ delete: false, caption: false });
    });

    it("gives other members only flagging", async () => {
        await expect(perms("uid_other", "m_by_member")).resolves.toEqual({
            delete: false, caption: false, move: false, report: true,
        });
        // Moderators' media is not the Host's, but plain members still can't touch it.
        await expect(perms("uid_other", "m_by_mod")).resolves.toMatchObject({ delete: false });
    });

    it("doesn't move media that's still processing", async () => {
        await expect(perms("uid_member", "m_uploading")).resolves.toMatchObject({ move: false });
    });
});

describe("summarizeReactions", () => {
    const me = "p_me" as Id<"profiles">;
    const r = (emoji: string, profileId: string, createdAt: number) => ({
        emoji,
        profileId: profileId as Id<"profiles">,
        createdAt,
    });

    it("counts each emoji, most used first, and finds mine", () => {
        expect(
            summarizeReactions([r("🔥", "a", 1), r("❤️", "b", 2), r("❤️", "p_me", 3), r("😂", "c", 4)], me),
        ).toEqual({
            counts: [
                { emoji: "❤️", count: 2 },
                { emoji: "🔥", count: 1 },
                { emoji: "😂", count: 1 },
            ],
            total: 4,
            mine: "❤️",
        });
    });

    it("is empty with no reactions", () => {
        expect(summarizeReactions([], me)).toEqual({ counts: [], total: 0, mine: null });
    });
});

describe("isReactionEmoji", () => {
    it("accepts any single standard emoji", () => {
        for (const emoji of ["❤️", "😂", "🫠", "👍🏽", "👨‍👩‍👧", "🧑🏿‍🚀", "🇯🇵", "🏴󠁧󠁢󠁳󠁣󠁴󠁿", "1️⃣"]) {
            expect(isReactionEmoji(emoji)).toBe(true);
        }
    });

    it("rejects text, several emoji, and non-emoji presentation", () => {
        for (const value of ["", "a", "lol", "😂😂", "❤️ ", "❤"]) {
            expect(isReactionEmoji(value)).toBe(false);
        }
    });
});

import { paginationOptsValidator, PaginationResult } from "convex/server";
import { v } from "convex/values";
import { InboxNotification, NotificationActor } from "../types/Notification";
import { internal } from "./_generated/api";
import { Doc, Id } from "./_generated/dataModel";
import { internalMutation, mutation, query, QueryCtx } from "./_generated/server";
import { deriveEffectiveRole, getCurrentProfile, requireProfile } from "./lib/auth";
import { CLEAR_BATCH_SIZE, getInboxSeenAt, notifyRoster } from "./lib/notifications";

/** Unread rows counted for the badge; the client shows "99+" past it. */
const UNREAD_COUNT_LIMIT = 100;

/**
 * Per-request lookups shared across inbox rows: several rows usually point at the
 * same album, and the same few people.
 */
function inboxLookups(ctx: QueryCtx, profileId: Id<"profiles">) {
    const albums = new Map<Id<"albums">, Promise<Doc<"albums"> | null>>();
    const access = new Map<Id<"albums">, Promise<boolean>>();
    const actors = new Map<Id<"profiles">, Promise<NotificationActor | null>>();

    const album = (id: Id<"albums">) => {
        if (!albums.has(id)) albums.set(id, ctx.db.get(id));
        return albums.get(id)!;
    };
    /** Still on the roster: leaving or being removed hides the album's notifications. */
    const canSee = (id: Id<"albums">) => {
        if (!access.has(id)) {
            access.set(id, deriveEffectiveRole(ctx, id, profileId).then((role) => role !== "not-a-member"));
        }
        return access.get(id)!;
    };
    const actor = (id: Id<"profiles">) => {
        if (!actors.has(id)) {
            actors.set(id, ctx.db.get(id).then((p) => p && p.isDeleted !== true
                ? { _id: p._id, nickname: p.nickname, avatarKey: p.avatarKey, ssoAvatarUrl: p.ssoAvatarUrl }
                : null));
        }
        return actors.get(id)!;
    };
    return { album, canSee, actor };
}

/**
 * The caller's inbox, newest activity first. Rows for albums they've left, and
 * activity whose photo is gone, are left out (so a page can be short).
 */
export const listInbox = query({
    args: { paginationOpts: paginationOptsValidator },
    handler: async (ctx, { paginationOpts }): Promise<PaginationResult<InboxNotification>> => {
        const profile = await getCurrentProfile(ctx);
        if (!profile) return { page: [], isDone: true, continueCursor: "" };

        const result = await ctx.db.query("notifications")
            .withIndex("by_recipient_updatedAt", q => q.eq("recipientId", profile._id))
            .order("desc")
            .paginate(paginationOpts);

        const lookups = inboxLookups(ctx, profile._id);
        const rows = await Promise.all(result.page.map(async (n): Promise<InboxNotification | null> => {
            const album = await lookups.album(n.albumId);
            if (!album || !(await lookups.canSee(n.albumId))) return null;

            const media = n.mediaId ? await ctx.db.get(n.mediaId) : null;
            const liveMedia = media && media.isDeleted !== true ? media : undefined;
            if (n.mediaId && !liveMedia && n.kind !== "media_added") return null;

            const actors = (await Promise.all(n.actorIds.slice(0, 2).map(lookups.actor)))
                .filter((a): a is NotificationActor => a !== null);

            return {
                _id: n._id,
                kind: n.kind,
                updatedAt: n.updatedAt,
                actors,
                actorCount: n.actorIds.length,
                itemCount: n.itemCount,
                preview: n.preview,
                album: {
                    _id: album._id,
                    title: album.title,
                    cover: album.cover,
                    publicCoverKey: album.publicCoverKey,
                    deletionScheduledAt: album.deletionScheduledAt,
                },
                media: liveMedia,
            };
        }));

        return { ...result, page: rows.filter((row): row is InboxNotification => row !== null) };
    },
});

/**
 * Badge state: how many rows changed since the inbox was last opened (capped at
 * `UNREAD_COUNT_LIMIT`), and when that was, so the inbox can keep highlighting
 * what was new when it opened.
 */
export const inboxSummary = query({
    args: {},
    returns: v.object({ unreadCount: v.number(), seenAt: v.number() }),
    handler: async (ctx) => {
        const profile = await getCurrentProfile(ctx);
        if (!profile) return { unreadCount: 0, seenAt: 0 };

        const seenAt = await getInboxSeenAt(ctx, profile._id);
        const unread = await ctx.db.query("notifications")
            .withIndex("by_recipient_updatedAt", q => q.eq("recipientId", profile._id).gt("updatedAt", seenAt))
            .take(UNREAD_COUNT_LIMIT);

        const lookups = inboxLookups(ctx, profile._id);
        const visible = await Promise.all(unread.map((n) => lookups.canSee(n.albumId)));
        return { unreadCount: visible.filter(Boolean).length, seenAt };
    },
});

/** Opening the inbox marks everything in it seen. */
export const markInboxSeen = mutation({
    args: {},
    returns: v.null(),
    handler: async (ctx) => {
        const profile = await requireProfile(ctx);
        const now = Date.now();
        const existing = await ctx.db.query("inboxState")
            .withIndex("by_profileId", q => q.eq("profileId", profile._id))
            .first();
        if (existing) await ctx.db.patch(existing._id, { seenAt: now });
        else await ctx.db.insert("inboxState", { profileId: profile._id, seenAt: now });
        return null;
    },
});

/**
 * Fan-out for a new upload, scheduled by `media.createMedia` so the commit stays
 * fast: every other member gets (or has bumped) one "added photos" row per album.
 */
export const notifyMediaAdded = internalMutation({
    args: { mediaId: v.id("media") },
    returns: v.null(),
    handler: async (ctx, { mediaId }) => {
        const media = await ctx.db.get(mediaId);
        if (!media || media.isDeleted === true) return null;
        const album = await ctx.db.get(media.albumId);
        if (!album) return null;

        await notifyRoster(ctx, album, {
            kind: "media_added",
            actorId: media.createdBy,
            mediaId,
            groupKey: `media_added:${album._id}`,
        });
        return null;
    },
});

/** Album purge (ADR-0002): delete its notifications in batches, rescheduling until none are left. */
export const purgeAlbumNotifications = internalMutation({
    args: { albumId: v.id("albums") },
    returns: v.null(),
    handler: async (ctx, { albumId }) => {
        const rows = await ctx.db.query("notifications")
            .withIndex("by_albumId", q => q.eq("albumId", albumId))
            .take(CLEAR_BATCH_SIZE);
        for (const row of rows) await ctx.db.delete(row._id);
        if (rows.length === CLEAR_BATCH_SIZE) {
            await ctx.scheduler.runAfter(0, internal.notifications.purgeAlbumNotifications, { albumId });
        }
        return null;
    },
});

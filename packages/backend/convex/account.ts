import { v } from "convex/values";
import { internal } from "./_generated/api";
import { Id } from "./_generated/dataModel";
import { internalAction, internalMutation, internalQuery, mutation, query } from "./_generated/server";
import {
    getEffectiveStatus,
    PURGE_DELAY_MS,
    restoreTrashedAlbum,
    trashAlbum,
} from "./lib/albumLifecycle";
import { signInCanCancelDeletion } from "./lib/accountDeletion";
import { requireProfile } from "./lib/auth";
import { deleteMediaAssets } from "./lib/mediaAssets";

/**
 * ADR-0006: account deletion with a 30-day grace period.
 *
 * Requesting deletion trashes every album the user hosts (members get the same
 * 30-day notice as a normal album deletion, ADR-0005) and schedules
 * `purgeAccount`. Signing back in before then cancels it and restores those
 * albums. The purge removes everything the user added anywhere, then their
 * memberships, friendships, avatar, Firebase user and profile.
 */

/** Runs after the hosted albums' own purges (same day), so it mostly finds them gone. */
const ACCOUNT_PURGE_LAG_MS = 60 * 60 * 1000;
/** Media items deleted per purge step. */
const MEDIA_BATCH_SIZE = 25;
/** Rows deleted per social/cleanup step. */
const ROW_BATCH_SIZE = 200;
/** How long to wait while hosted albums finish purging, and how many times. */
const HOSTED_POLL_MS = 60 * 1000;
/** Retry delay when the Firebase user couldn't be deleted. */
const FIREBASE_RETRY_MS = 60 * 60 * 1000;
/** Gives up (and logs) after this many waits or retries instead of looping forever. */
const MAX_ROUNDS = 500;

// ---------------------------------------------------------------------------
// Public
// ---------------------------------------------------------------------------

/** What deleting the account would do, for the confirmation screen. */
export const previewAccountDeletion = query({
    args: {},
    returns: v.object({
        hostedAlbums: v.array(v.object({ _id: v.id("albums"), title: v.string(), memberCount: v.number() })),
        otherAlbumsWithUploads: v.number(),
        graceDays: v.number(),
    }),
    handler: async (ctx) => {
        const profile = await requireProfile(ctx);

        const hosted = await ctx.db.query("albums")
            .withIndex("by_hostId", q => q.eq("hostId", profile._id))
            .collect();
        const hostedAlbums = await Promise.all(
            hosted
                .filter(album => getEffectiveStatus(album) !== "trashed")
                .map(async album => {
                    const members = await ctx.db.query("albumMembers")
                        .withIndex("by_album_status", q => q.eq("albumId", album._id).eq("status", "active"))
                        .collect();
                    return { _id: album._id, title: album.title, memberCount: members.length };
                }),
        );

        // Albums hosted by others where the user has uploads.
        const media = await ctx.db.query("media")
            .withIndex("by_profileId", q => q.eq("createdBy", profile._id))
            .collect();
        const hostedIds = new Set<string>(hosted.map(album => album._id));
        const otherAlbumIds = new Set(media.map(m => m.albumId).filter(id => !hostedIds.has(id)));

        return {
            hostedAlbums,
            otherAlbumsWithUploads: otherAlbumIds.size,
            graceDays: Math.round(PURGE_DELAY_MS / (24 * 60 * 60 * 1000)),
        };
    },
});

/** Start the 30-day grace period. The app signs out right after. */
export const requestAccountDeletion = mutation({
    args: {},
    returns: v.number(),
    handler: async (ctx) => {
        const profile = await requireProfile(ctx);
        if (profile.deletionScheduledAt !== undefined) return profile.deletionScheduledAt;

        const now = Date.now();
        const hosted = await ctx.db.query("albums")
            .withIndex("by_hostId", q => q.eq("hostId", profile._id))
            .collect();
        for (const album of hosted) {
            // Albums the Host already deleted keep their own (earlier) purge.
            if (getEffectiveStatus(album, now) === "trashed") continue;
            await trashAlbum(ctx, album, now);
            await ctx.db.patch(album._id, { trashedForAccountDeletion: true });
        }

        const deletionScheduledAt = now + PURGE_DELAY_MS;
        const scheduledDeletionId = await ctx.scheduler.runAt(
            deletionScheduledAt + ACCOUNT_PURGE_LAG_MS,
            internal.account.purgeAccount,
            { profileId: profile._id, round: 0 },
        );
        await ctx.db.patch(profile._id, { deletionScheduledAt, scheduledDeletionId });
        return deletionScheduledAt;
    },
});

/**
 * Cancel a pending deletion. Only a sign-in made after the request counts
 * (Firebase's `auth_time` claim): a session that was already open elsewhere
 * gets `sign-in-required`, so another device can't silently undo the request.
 * Restores the albums the request trashed.
 */
export const cancelAccountDeletion = mutation({
    args: {},
    returns: v.union(v.literal("cancelled"), v.literal("not-pending"), v.literal("sign-in-required")),
    handler: async (ctx) => {
        const profile = await requireProfile(ctx);
        if (profile.deletionScheduledAt === undefined) return "not-pending";

        const identity = await ctx.auth.getUserIdentity();
        if (!signInCanCancelDeletion(identity?.auth_time, profile.deletionScheduledAt)) {
            return "sign-in-required";
        }

        if (profile.scheduledDeletionId) {
            await ctx.scheduler.cancel(profile.scheduledDeletionId);
        }

        const hosted = await ctx.db.query("albums")
            .withIndex("by_hostId", q => q.eq("hostId", profile._id))
            .collect();
        for (const album of hosted) {
            if (!album.trashedForAccountDeletion) continue;
            if (getEffectiveStatus(album) === "trashed") await restoreTrashedAlbum(ctx, album);
            await ctx.db.patch(album._id, { trashedForAccountDeletion: undefined });
        }

        await ctx.db.patch(profile._id, { deletionScheduledAt: undefined, scheduledDeletionId: undefined });
        return "cancelled";
    },
});

// ---------------------------------------------------------------------------
// Purge
// ---------------------------------------------------------------------------

/** The profile to purge, or null when it's gone or its deletion was cancelled. */
export const getPurgeTarget = internalQuery({
    args: { profileId: v.id("profiles") },
    handler: async (ctx, { profileId }) => {
        const profile = await ctx.db.get(profileId);
        if (!profile || profile.deletionScheduledAt === undefined) return null;
        if (Date.now() < profile.deletionScheduledAt) return null;

        const hosted = await ctx.db.query("albums")
            .withIndex("by_hostId", q => q.eq("hostId", profileId))
            .collect();
        return { profile, hostedAlbumIds: hosted.map(album => album._id) };
    },
});

/** Make sure a hosted album is trashed so `purgeAlbum` will take it. */
export const trashAlbumForAccountPurge = internalMutation({
    args: { albumId: v.id("albums") },
    handler: async (ctx, { albumId }) => {
        const album = await ctx.db.get(albumId);
        if (album) await trashAlbum(ctx, album);
    },
});

export const nextOwnMediaBatch = internalQuery({
    args: { profileId: v.id("profiles") },
    handler: async (ctx, { profileId }) => {
        return await ctx.db.query("media")
            .withIndex("by_profileId", q => q.eq("createdBy", profileId))
            .take(MEDIA_BATCH_SIZE);
    },
});

/**
 * Delete up to ROW_BATCH_SIZE of the user's remaining rows, in order: comments
 * (and replies to them), reactions, reports, invite codes, memberships,
 * friendships, and their inbox. Returns true once none are left.
 */
type RowTable =
    | "reactions" | "mediaReports" | "inviteCodes" | "albumMembers" | "friendships"
    | "notifications" | "inboxState" | "uploadFailures";

export const deleteAccountRowsBatch = internalMutation({
    args: { profileId: v.id("profiles") },
    handler: async (ctx, { profileId }) => {
        let budget = ROW_BATCH_SIZE;
        const remove = async (id: Id<"comments" | RowTable>) => {
            await ctx.db.delete(id);
            budget--;
        };

        const comments = await ctx.db.query("comments")
            .withIndex("by_profileId", q => q.eq("createdBy", profileId))
            .take(budget);
        for (const comment of comments) {
            if (!comment.parentCommentId) {
                const replies = await ctx.db.query("comments")
                    .withIndex("by_parentCommentId", q => q.eq("parentCommentId", comment._id))
                    .collect();
                for (const reply of replies) await remove(reply._id);
            }
            if (await ctx.db.get(comment._id)) await remove(comment._id);
        }
        if (budget <= 0) return false;

        const tables: Array<() => Promise<Array<{ _id: Id<RowTable> }>>> = [
            () => ctx.db.query("reactions").withIndex("by_profileId", q => q.eq("profileId", profileId)).take(budget),
            () => ctx.db.query("mediaReports").withIndex("by_reportedBy", q => q.eq("reportedBy", profileId)).take(budget),
            () => ctx.db.query("inviteCodes").withIndex("by_createdBy", q => q.eq("createdBy", profileId)).take(budget),
            () => ctx.db.query("albumMembers").withIndex("by_profileId", q => q.eq("profileId", profileId)).take(budget),
            () => ctx.db.query("friendships").withIndex("by_senderId", q => q.eq("senderId", profileId)).take(budget),
            () => ctx.db.query("friendships").withIndex("by_recipientId", q => q.eq("recipientId", profileId)).take(budget),
            () => ctx.db.query("notifications").withIndex("by_recipient_updatedAt", q => q.eq("recipientId", profileId)).take(budget),
            () => ctx.db.query("inboxState").withIndex("by_profileId", q => q.eq("profileId", profileId)).take(budget),
            () => ctx.db.query("uploadFailures").withIndex("by_profileId", q => q.eq("profileId", profileId)).take(budget),
        ];
        for (const next of tables) {
            const rows = await next();
            for (const row of rows) await remove(row._id);
            if (budget <= 0) return false;
        }
        return true;
    },
});

/** Final step: the storage counter and the profile itself. */
export const deleteProfileDoc = internalMutation({
    args: { profileId: v.id("profiles") },
    handler: async (ctx, { profileId }) => {
        // One row per profile (lib/storage.ts); take a few in case of a duplicate.
        const usage = await ctx.db.query("storageUsage")
            .withIndex("by_profileId", q => q.eq("profileId", profileId))
            .take(10);
        for (const row of usage) await ctx.db.delete(row._id);
        if (await ctx.db.get(profileId)) await ctx.db.delete(profileId);
    },
});

/**
 * Purge an account whose grace period has ended. A resumable sequence of steps;
 * each call does a bounded amount of work and reschedules itself:
 *  1. hosted albums, through the normal album purge (waits until they're gone);
 *  2. the user's media in other albums (assets, then docs);
 *  3. comments, reactions, reports, invite codes, memberships, friendships;
 *  4. avatar, Firebase user, storage counter and profile.
 * Everything is idempotent, so a crashed step is safe to re-run.
 */
export const purgeAccount = internalAction({
    args: { profileId: v.id("profiles"), round: v.number() },
    returns: v.null(),
    handler: async (ctx, { profileId, round }) => {
        const target = await ctx.runQuery(internal.account.getPurgeTarget, { profileId });
        if (!target) return null;
        const { profile, hostedAlbumIds } = target;

        const retryLater = async (delayMs: number, reason: string) => {
            if (round >= MAX_ROUNDS) {
                console.error(`purgeAccount(${profileId}) gave up after ${round} rounds: ${reason}`);
                return;
            }
            await ctx.scheduler.runAfter(delayMs, internal.account.purgeAccount, { profileId, round: round + 1 });
        };
        const continueNow = () =>
            ctx.scheduler.runAfter(0, internal.account.purgeAccount, { profileId, round });

        // 1. Hosted albums. purgeAlbum is batched and reschedules itself; nudge each
        //    one and check back until every album doc is gone.
        if (hostedAlbumIds.length > 0) {
            for (const albumId of hostedAlbumIds) {
                await ctx.runMutation(internal.account.trashAlbumForAccountPurge, { albumId });
                await ctx.runAction(internal.albums.purgeAlbum, { albumId });
            }
            await retryLater(HOSTED_POLL_MS, `${hostedAlbumIds.length} hosted album(s) still purging`);
            return null;
        }

        // 2. The user's uploads in other people's albums.
        const media = await ctx.runQuery(internal.account.nextOwnMediaBatch, { profileId });
        for (const m of media) {
            await deleteMediaAssets(ctx, m);
            await ctx.runMutation(internal.media.deleteMediaDoc, { mediaId: m._id });
        }
        if (media.length === MEDIA_BATCH_SIZE) {
            await continueNow();
            return null;
        }

        // 3. Everything else that references the profile.
        const rowsDone = await ctx.runMutation(internal.account.deleteAccountRowsBatch, { profileId });
        if (!rowsDone) {
            await continueNow();
            return null;
        }

        // 4. Avatar, sign-in, and the profile itself.
        if (profile.avatarKey) {
            await ctx.runAction(internal.r2.deleteAvatarObject, { avatarKey: profile.avatarKey });
        }
        try {
            await ctx.runAction(internal.firebaseAdmin.deleteFirebaseUser, { uid: profile.firebaseUID });
        } catch (error) {
            console.error(`purgeAccount(${profileId}): couldn't delete the Firebase user`, error);
            await retryLater(FIREBASE_RETRY_MS, "Firebase user deletion keeps failing");
            return null;
        }
        await ctx.runMutation(internal.account.deleteProfileDoc, { profileId });
        return null;
    },
});

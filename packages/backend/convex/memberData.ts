import { v } from "convex/values";
import { internal } from "./_generated/api";
import { Id } from "./_generated/dataModel";
import { internalAction, internalMutation, internalQuery } from "./_generated/server";
import { deleteMediaAssets } from "./lib/mediaAssets";

/**
 * ADR-0005: removing one member's data from one album, for "Delete My Data" and
 * "Leave & Delete My Photos" (and, later, account deletion). "Data" is the
 * member's media (with its R2/Stream assets), comments, reactions and reports in
 * that album. Everything here is idempotent, so a failed run can simply re-run.
 */

const MEMBER_PURGE_BATCH_SIZE = 25;

export const nextMemberMediaBatch = internalQuery({
    args: { albumId: v.id("albums"), profileId: v.id("profiles") },
    handler: async (ctx, { albumId, profileId }) => {
        return await ctx.db.query("media")
            .withIndex("by_album_createdBy", q => q.eq("albumId", albumId).eq("createdBy", profileId))
            .take(MEMBER_PURGE_BATCH_SIZE);
    },
});

/** The member's comments (with replies to them), reactions and reports in one album. */
export const deleteMemberSocialInAlbum = internalMutation({
    args: { albumId: v.id("albums"), profileId: v.id("profiles") },
    handler: async (ctx, { albumId, profileId }) => {
        const inAlbum = async (mediaId: Id<"media">) =>
            (await ctx.db.get(mediaId))?.albumId === albumId;

        const comments = await ctx.db.query("comments")
            .withIndex("by_profileId", q => q.eq("createdBy", profileId))
            .collect();
        for (const comment of comments) {
            if (!(await inAlbum(comment.mediaId))) continue;
            // A deleted top-level comment takes its replies with it, as in deleteComment.
            if (!comment.parentCommentId) {
                const replies = await ctx.db.query("comments")
                    .withIndex("by_parentCommentId", q => q.eq("parentCommentId", comment._id))
                    .collect();
                for (const reply of replies) await ctx.db.delete(reply._id);
            }
            // May already be gone as a reply to one of the member's own comments.
            if (await ctx.db.get(comment._id)) await ctx.db.delete(comment._id);
        }

        const reactions = await ctx.db.query("reactions")
            .withIndex("by_profileId", q => q.eq("profileId", profileId))
            .collect();
        for (const reaction of reactions) {
            if (await inAlbum(reaction.mediaId)) await ctx.db.delete(reaction._id);
        }

        const reports = await ctx.db.query("mediaReports")
            .withIndex("by_albumId", q => q.eq("albumId", albumId))
            .collect();
        for (const report of reports) {
            if (report.reportedBy === profileId) await ctx.db.delete(report._id);
        }
    },
});

/**
 * Delete a member's media in batches (assets first, then the doc, which frees
 * their storage and moves the album cover off it), rescheduling until none is
 * left, then their comments, reactions and reports.
 */
export const purgeMemberAlbumData = internalAction({
    args: { albumId: v.id("albums"), profileId: v.id("profiles") },
    handler: async (ctx, { albumId, profileId }) => {
        const batch = await ctx.runQuery(internal.memberData.nextMemberMediaBatch, { albumId, profileId });
        for (const media of batch) {
            await deleteMediaAssets(ctx, media);
            await ctx.runMutation(internal.media.deleteMediaDoc, { mediaId: media._id });
        }
        if (batch.length === MEMBER_PURGE_BATCH_SIZE) {
            await ctx.scheduler.runAfter(0, internal.memberData.purgeMemberAlbumData, { albumId, profileId });
            return;
        }

        await ctx.runMutation(internal.memberData.deleteMemberSocialInAlbum, { albumId, profileId });
    },
});

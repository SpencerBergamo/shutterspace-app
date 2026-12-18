import { ConvexError, v } from "convex/values";
import { MAX_COMMENT_LENGTH } from "../types/Comment";
import { mutation, query } from "./_generated/server";
import {
    canDeleteComment,
    listMediaComments,
    requireMediaSocialAccess,
} from "./lib/mediaSocial";
import { clearCommentNotifications, notify } from "./lib/notifications";

/**
 * A media item's comments, oldest first, with author and whether the caller may
 * delete each one. Null when the caller can't see the media (not a member, or
 * the media was deleted while the comments were open).
 */
export const getMediaComments = query({
    args: { mediaId: v.id("media") },
    handler: async (ctx, { mediaId }) => listMediaComments(ctx, mediaId),
})

/**
 * ADR-0004: any active album member may comment on any media, including in
 * archived albums. Threading is one level only (a reply may not have a parent
 * that is itself a reply).
 */
export const addComment = mutation({
    args: {
        mediaId: v.id("media"),
        text: v.string(),
        parentCommentId: v.optional(v.id("comments")),
    },
    handler: async (ctx, { mediaId, text, parentCommentId }) => {
        const trimmed = text.trim();
        if (trimmed.length === 0) throw new ConvexError("Comment cannot be empty");
        if (trimmed.length > MAX_COMMENT_LENGTH) throw new ConvexError("Comment is too long");

        const { profile, media } = await requireMediaSocialAccess(ctx, mediaId);

        const parent = parentCommentId ? await ctx.db.get(parentCommentId) : null;
        if (parentCommentId) {
            if (!parent || parent.mediaId !== mediaId) throw new ConvexError("Parent comment not found");
            // One level of threading only (ADR-0004).
            if (parent.parentCommentId) throw new ConvexError("Replies cannot be nested further");
        }

        const commentId = await ctx.db.insert("comments", {
            mediaId,
            createdBy: profile._id,
            text: trimmed,
            createdAt: Date.now(),
            parentCommentId,
        });

        // Inbox: the parent's author hears about a reply; the photo's owner about any
        // comment, unless they're that author (one row, not two).
        const event = { albumId: media.albumId, actorId: profile._id, mediaId, commentId, preview: trimmed };
        if (parent) await notify(ctx, { ...event, recipientId: parent.createdBy, kind: "reply" });
        if (parent?.createdBy !== media.createdBy) {
            await notify(ctx, { ...event, recipientId: media.createdBy, kind: "comment" });
        }

        return commentId;
    }
})

/**
 * ADR-0004: the author may delete their own comment; a Moderator or Host may
 * delete any comment (flat content moderation, consistent with media).
 * Deleting a top-level comment also removes its direct replies.
 */
export const deleteComment = mutation({
    args: { commentId: v.id("comments") },
    handler: async (ctx, { commentId }) => {
        const comment = await ctx.db.get(commentId);
        if (!comment) return;

        // Removing content stays allowed while the album awaits deletion (ADR-0005).
        const access = await requireMediaSocialAccess(ctx, comment.mediaId, { allowTrashed: true });
        if (!canDeleteComment(comment, access)) {
            throw new ConvexError("You don't have permission to delete this comment");
        }

        // Remove direct replies when deleting a top-level comment.
        if (!comment.parentCommentId) {
            const replies = await ctx.db.query("comments")
                .withIndex("by_parentCommentId", q => q.eq("parentCommentId", commentId))
                .collect();
            for (const reply of replies) {
                await clearCommentNotifications(ctx, reply._id);
                await ctx.db.delete(reply._id);
            }
        }

        await clearCommentNotifications(ctx, commentId);
        await ctx.db.delete(commentId);
    }
})

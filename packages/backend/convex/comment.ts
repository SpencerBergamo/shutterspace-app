import { ConvexError, v } from "convex/values";
import { MAX_COMMENT_LENGTH } from "../types/Comment";
import { mutation, query } from "./_generated/server";
import {
    canDeleteComment,
    getMediaSocialAccess,
    listMediaComments,
    requireMediaSocialAccess,
} from "./lib/mediaSocial";

/**
 * A media item's comments, oldest first, with author and whether the caller may
 * delete each one. Null when the caller can't see the media (not a member, or
 * the media was deleted while the comments were open).
 */
export const getMediaComments = query({
    args: { mediaId: v.id("media") },
    handler: async (ctx, { mediaId }) => listMediaComments(ctx, mediaId),
})

/** Number of comments (replies included) on a media item; 0 when not visible. */
export const getMediaCommentCount = query({
    args: { mediaId: v.id("media") },
    returns: v.number(),
    handler: async (ctx, { mediaId }) => {
        if (!(await getMediaSocialAccess(ctx, mediaId))) return 0;
        const comments = await ctx.db.query("comments")
            .withIndex("by_mediaId", q => q.eq("mediaId", mediaId))
            .collect();
        return comments.length;
    }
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

        const { profile } = await requireMediaSocialAccess(ctx, mediaId);

        if (parentCommentId) {
            const parent = await ctx.db.get(parentCommentId);
            if (!parent || parent.mediaId !== mediaId) throw new ConvexError("Parent comment not found");
            // One level of threading only (ADR-0004).
            if (parent.parentCommentId) throw new ConvexError("Replies cannot be nested further");
        }

        return await ctx.db.insert("comments", {
            mediaId,
            createdBy: profile._id,
            text: trimmed,
            createdAt: Date.now(),
            parentCommentId,
        });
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

        const access = await requireMediaSocialAccess(ctx, comment.mediaId);
        if (!canDeleteComment(comment, access)) {
            throw new ConvexError("You don't have permission to delete this comment");
        }

        // Remove direct replies when deleting a top-level comment.
        if (!comment.parentCommentId) {
            const replies = await ctx.db.query("comments")
                .withIndex("by_parentCommentId", q => q.eq("parentCommentId", commentId))
                .collect();
            for (const reply of replies) await ctx.db.delete(reply._id);
        }

        await ctx.db.delete(commentId);
    }
})

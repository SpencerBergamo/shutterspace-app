import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getMediaSocialAccess, requireMediaSocialAccess } from "./lib/mediaSocial";

/** Like count for a media plus whether the caller has liked it; empty when not visible. */
export const getMediaLikes = query({
    args: { mediaId: v.id("media") },
    returns: v.object({ count: v.number(), likedByMe: v.boolean() }),
    handler: async (ctx, { mediaId }) => {
        const access = await getMediaSocialAccess(ctx, mediaId);
        if (!access) return { count: 0, likedByMe: false };

        const likes = await ctx.db.query("likes")
            .withIndex("by_mediaId", q => q.eq("mediaId", mediaId))
            .collect();

        return {
            count: likes.length,
            likedByMe: likes.some(l => l.profileId === access.profile._id),
        };
    }
})

/**
 * ADR-0004: any member may toggle one like per media (like/unlike). Likes are
 * not moderatable — only the liker can unlike. Allowed on any album status
 * except trashed (which is hidden from everyone).
 */
export const toggleLike = mutation({
    args: { mediaId: v.id("media") },
    returns: v.object({ liked: v.boolean() }),
    handler: async (ctx, { mediaId }) => {
        const { profile } = await requireMediaSocialAccess(ctx, mediaId);

        const existing = await ctx.db.query("likes")
            .withIndex("by_mediaId_profileId", q => q.eq("mediaId", mediaId).eq("profileId", profile._id))
            .first();

        if (existing) {
            await ctx.db.delete(existing._id);
            return { liked: false };
        }

        await ctx.db.insert("likes", {
            mediaId,
            profileId: profile._id,
            createdAt: Date.now(),
        });
        return { liked: true };
    }
})

import { ConvexError, v } from "convex/values";
import { isReactionEmoji } from "../types/Reaction";
import { mutation } from "./_generated/server";
import { requireMediaSocialAccess } from "./lib/mediaSocial";
import { notify } from "./lib/notifications";

/**
 * React to media with one emoji, replace your reaction, or remove it (`emoji: null`).
 * Any member, on any album status but trashed (ADR-0004: social, not uploads);
 * in a trashed album a reaction can still be removed (ADR-0005).
 * Counts are read through `mediaDetails.getMediaDetails`.
 */
export const setReaction = mutation({
    args: { mediaId: v.id("media"), emoji: v.union(v.string(), v.null()) },
    returns: v.union(v.string(), v.null()),
    handler: async (ctx, { mediaId, emoji }) => {
        if (emoji !== null && !isReactionEmoji(emoji)) throw new ConvexError("Unsupported reaction");
        const { profile, media } = await requireMediaSocialAccess(ctx, mediaId, { allowTrashed: emoji === null });

        const existing = await ctx.db.query("reactions")
            .withIndex("by_mediaId_profileId", q => q.eq("mediaId", mediaId).eq("profileId", profile._id))
            .first();

        if (emoji === null) {
            if (existing) await ctx.db.delete(existing._id);
            return null;
        }
        if (existing) {
            if (existing.emoji !== emoji) await ctx.db.patch(existing._id, { emoji, createdAt: Date.now() });
            return emoji;
        }
        await ctx.db.insert("reactions", { mediaId, profileId: profile._id, emoji, createdAt: Date.now() });
        // Inbox: only a new reaction notifies; changing the emoji doesn't again.
        await notify(ctx, {
            recipientId: media.createdBy,
            kind: "reaction",
            albumId: media.albumId,
            actorId: profile._id,
            mediaId,
            preview: emoji,
            groupKey: `reaction:${mediaId}`,
        });
        return emoji;
    },
})

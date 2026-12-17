import { ConvexError, v } from "convex/values";
import { mutation } from "./_generated/server";
import { canReportMedia, requireMediaSocialAccess } from "./lib/mediaSocial";

/**
 * "Flag Inappropriate": record that the caller reported this media. Reporting
 * twice is a no-op. There is no review queue yet; reports are read from the
 * Convex dashboard (`mediaReports`).
 */
export const reportMedia = mutation({
    args: { mediaId: v.id("media") },
    handler: async (ctx, { mediaId }) => {
        const access = await requireMediaSocialAccess(ctx, mediaId);
        if (!canReportMedia(access)) throw new ConvexError("You can't flag your own upload");

        const existing = await ctx.db.query("mediaReports")
            .withIndex("by_mediaId_reportedBy", q => q.eq("mediaId", mediaId).eq("reportedBy", access.profile._id))
            .first();
        if (existing) return;

        await ctx.db.insert("mediaReports", {
            mediaId,
            albumId: access.media.albumId,
            reportedBy: access.profile._id,
            createdAt: Date.now(),
        });
    },
})

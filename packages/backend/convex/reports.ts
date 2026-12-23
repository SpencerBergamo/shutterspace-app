import { ConvexError, v } from "convex/values";
import { mutation } from "./_generated/server";
import { requireProfile } from "./lib/auth";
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

/** Rows kept per profile; older ones are dropped as new ones arrive. */
const MAX_UPLOAD_FAILURES = 50;
const clip = (text: string, max: number) => text.slice(0, max);

/**
 * Record an upload that failed on the device, so it can be seen in the Convex
 * dashboard (`uploadFailures`) and logs. Diagnostics only: no filenames or URLs.
 */
export const reportUploadFailure = mutation({
    args: {
        albumId: v.optional(v.id("albums")),
        stage: v.string(),
        error: v.string(),
        final: v.boolean(),
        attempts: v.number(),
        mediaType: v.optional(v.string()),
        extension: v.optional(v.string()),
        size: v.optional(v.number()),
        platform: v.string(),
        osVersion: v.string(),
        appVersion: v.optional(v.string()),
    },
    returns: v.null(),
    handler: async (ctx, args) => {
        const profile = await requireProfile(ctx);
        const row = {
            ...args,
            stage: clip(args.stage, 32),
            error: clip(args.error, 500),
            mediaType: args.mediaType && clip(args.mediaType, 16),
            extension: args.extension && clip(args.extension, 16),
            platform: clip(args.platform, 16),
            osVersion: clip(args.osVersion, 32),
            appVersion: args.appVersion && clip(args.appVersion, 32),
        };

        const newestFirst = await ctx.db.query("uploadFailures")
            .withIndex("by_profileId", q => q.eq("profileId", profile._id))
            .order("desc")
            .take(MAX_UPLOAD_FAILURES + 10);
        for (const old of newestFirst.slice(MAX_UPLOAD_FAILURES - 1)) await ctx.db.delete(old._id);

        await ctx.db.insert("uploadFailures", { ...row, profileId: profile._id, createdAt: Date.now() });
        console.warn("Upload failed on device", { profileId: profile._id, ...row });
        return null;
    },
})

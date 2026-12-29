import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, internalQuery } from "./_generated/server";
import { albumAllowsUploads, albumIsLive } from "./lib/albumLifecycle";
import { deriveEffectiveRole, requireProfile } from "./lib/auth";
import { insertMedia } from "./lib/insertMedia";
import { FINISH_LEASE_MS, videoUploadPollDelay } from "./lib/videoUpload";

/** Database side of background video uploads; the actions are in videoUploads.ts. */

/** The caller's unfinished upload of this asset, and whether it's already in the album. */
export const findMine = internalQuery({
    args: { albumId: v.id("albums"), assetId: v.string() },
    handler: async (ctx, { albumId, assetId }) => {
        const profile = await requireProfile(ctx);
        const media = await ctx.db
            .query("media")
            .withIndex("by_assetId", (q) => q.eq("assetId", assetId))
            .filter((q) => q.and(q.eq(q.field("albumId"), albumId), q.eq(q.field("createdBy"), profile._id)))
            .first();
        const uploads = await ctx.db
            .query("videoUploads")
            .withIndex("by_uploader_asset", (q) =>
                q.eq("createdBy", profile._id).eq("albumId", albumId).eq("assetId", assetId))
            .order("desc")
            .take(5);
        return { inAlbum: media !== null, upload: uploads.find((row) => row.status !== "done") ?? null };
    },
});

export const get = internalQuery({
    args: { id: v.id("videoUploads") },
    handler: async (ctx, { id }) => await ctx.db.get(id),
});

export const create = internalMutation({
    args: {
        albumId: v.id("albums"),
        assetId: v.string(),
        filename: v.string(),
        size: v.number(),
        duration: v.number(),
        width: v.optional(v.number()),
        height: v.optional(v.number()),
        dateTaken: v.optional(v.string()),
        partBytes: v.number(),
        key: v.string(),
        r2UploadId: v.string(),
    },
    returns: v.id("videoUploads"),
    handler: async (ctx, args) => {
        const profile = await requireProfile(ctx);
        const id = await ctx.db.insert("videoUploads", { ...args, createdBy: profile._id, status: "uploading" });
        await ctx.scheduler.runAfter(videoUploadPollDelay(0), internal.videoUploads.poll, { id });
        return id;
    },
});

/** Lets one caller at a time finish an upload. False if someone else is on it, or it's over. */
export const claim = internalMutation({
    args: { id: v.id("videoUploads") },
    returns: v.boolean(),
    handler: async (ctx, { id }) => {
        const row = await ctx.db.get(id);
        if (!row || row.status === "done") return false;
        if (row.status === "finishing" && Date.now() - (row.claimedAt ?? 0) < FINISH_LEASE_MS) return false;
        await ctx.db.patch(id, { status: "finishing", claimedAt: Date.now() });
        return true;
    },
});

/** A finishing attempt hit a temporary problem: let the next one try. */
export const release = internalMutation({
    args: { id: v.id("videoUploads") },
    returns: v.null(),
    handler: async (ctx, { id }) => {
        const row = await ctx.db.get(id);
        if (row?.status === "finishing") await ctx.db.patch(id, { status: "uploading", claimedAt: undefined });
        return null;
    },
});

export const setStreamUid = internalMutation({
    args: { id: v.id("videoUploads"), streamUid: v.string() },
    returns: v.null(),
    handler: async (ctx, { id, streamUid }) => {
        await ctx.db.patch(id, { streamUid });
        return null;
    },
});

/**
 * Adds the video to the album on the uploader's behalf. Everything is checked again: hours
 * may have passed, and they may have left or the album may be gone.
 */
export const commit = internalMutation({
    args: { id: v.id("videoUploads") },
    returns: v.null(),
    handler: async (ctx, { id }) => {
        const row = await ctx.db.get(id);
        if (!row || row.status === "done") return null;
        if (!row.streamUid) throw new Error("Video upload has no Stream video yet");

        const profile = await ctx.db.get(row.createdBy);
        const album = await ctx.db.get(row.albumId);
        if (!album || !albumIsLive(album)) throw new ConvexError("Album not found");
        if (!albumAllowsUploads(album)) throw new ConvexError("Album is archived and no longer accepts uploads");
        if (!profile || (await deriveEffectiveRole(ctx, row.albumId, row.createdBy)) === "not-a-member") {
            throw new ConvexError("You are not a member of this album");
        }

        await insertMedia(ctx, profile, album, {
            assetId: row.assetId,
            filename: row.filename,
            identifier: {
                type: "video",
                videoUid: row.streamUid,
                duration: row.duration,
                width: row.width,
                height: row.height,
            },
            size: row.size,
            dateTaken: row.dateTaken,
        });
        await ctx.db.patch(id, { status: "done", claimedAt: undefined });
        return null;
    },
});

export const remove = internalMutation({
    args: { id: v.id("videoUploads") },
    returns: v.null(),
    handler: async (ctx, { id }) => {
        if (await ctx.db.get(id)) await ctx.db.delete(id);
        return null;
    },
});

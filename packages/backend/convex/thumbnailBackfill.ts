import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";
import { isValidThumbnailId } from "./lib/albumCover";
import { adjustStorageUsed } from "./lib/storage";
import {
    THUMB_BACKFILL_MAX_EDGE,
    THUMB_BACKFILL_SCAN_PAGE,
    ThumbnailBackfillItem,
    thumbnailBackfillItem,
} from "./lib/thumbnailBackfill";
import { MAX_THUMBNAIL_BYTES } from "./lib/uploadPolicy";

/**
 * 1.2.0: grid thumbnails for images uploaded before #11 (those still load the
 * original in the grid). Driven by the one-off Worker in tools/thumb-backfill
 * through the `/thumb-backfill/*` HTTP routes (shared secret, see http.ts).
 *
 * `attach` adds each thumbnail to the uploader's `storageUsage`, like an upload does.
 */

/** One scan page of the media table; returns only rows that need a thumbnail. */
export const listCandidates = internalQuery({
    args: { cursor: v.union(v.string(), v.null()) },
    returns: v.object({
        items: v.array(v.object({
            mediaId: v.id("media"),
            sourceKey: v.string(),
            thumbKey: v.string(),
            thumbId: v.string(),
        })),
        cursor: v.string(),
        isDone: v.boolean(),
    }),
    handler: async (ctx, { cursor }) => {
        const page = await ctx.db.query("media").paginate({ cursor, numItems: THUMB_BACKFILL_SCAN_PAGE });
        const items = page.page
            .map(thumbnailBackfillItem)
            .filter((item): item is ThumbnailBackfillItem => item !== null);
        return { items, cursor: page.continueCursor, isDone: page.isDone };
    },
});

/**
 * Records a thumbnail the Worker has written to R2.
 * - "attached": row now points at it
 * - "kept": row already has a thumbnail (a re-run). Thumbnail keys are derived from
 *   the original's id, so it is this same object: the Worker must NOT delete it
 * - "gone": row deleted or no longer eligible. A hard delete of a row without
 *   `thumbId` only removes the original, so the Worker deletes the object it wrote
 */
export const attach = internalMutation({
    args: {
        mediaId: v.id("media"),
        thumbId: v.string(),
        size: v.number(),
    },
    returns: v.union(v.literal("attached"), v.literal("gone"), v.literal("kept")),
    handler: async (ctx, { mediaId, thumbId, size }) => {
        const media = await ctx.db.get(mediaId);
        if (!media || media.isDeleted || media.identifier.type !== "image") return "gone";
        if (media.thumbId) return "kept";
        if (!isValidThumbnailId(media.identifier.imageId, thumbId)) return "gone";
        if (!Number.isInteger(size) || size <= 0 || size > MAX_THUMBNAIL_BYTES) return "gone";

        await ctx.db.patch(mediaId, { thumbId, thumbSize: size, thumbMaxEdge: THUMB_BACKFILL_MAX_EDGE });
        await adjustStorageUsed(ctx, media.createdBy, size);
        return "attached";
    },
});

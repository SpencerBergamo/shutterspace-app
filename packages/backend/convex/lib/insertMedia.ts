import { ConvexError } from "convex/values";
import type { MediaIdentifier } from "../../types/Media";
import { internal } from "../_generated/api";
import type { Doc } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { coverFromMedia, isValidObjectId, isValidThumbnailId } from "./albumCover";
import { parseExifToEpoch } from "./dates";
import { syncPublicCover } from "./publicCoverSync";
import { adjustStorageUsed } from "./storage";
import { VIDEO_STATUS_POLL_DELAYS_MS } from "./streamStatus";
import { assertValidSize, MAX_THUMBNAIL_BYTES } from "./uploadPolicy";

export interface NewMedia {
    assetId: string;
    filename: string;
    identifier: MediaIdentifier;
    setThumbnail?: boolean;
    thumbnail?: { thumbId: string; size: number; maxEdge?: number };
    size?: number;
    dateTaken?: string;
    location?: Doc<"media">["location"];
}

/**
 * Adds an uploaded photo or video to an album: the row, usage, notifications and cover.
 * Callers check that `profile` may upload to `album`. Does nothing if this uploader
 * already added this asset.
 */
export async function insertMedia(
    ctx: MutationCtx,
    profile: Doc<"profiles">,
    album: Doc<"albums">,
    args: NewMedia,
): Promise<void> {
    // Idempotent per (assetId, album, uploader): the client upload queue may retry a
    // commit whose acknowledgement was lost to a network drop. Don't insert a duplicate
    // row or double-count storage.
    const existing = await ctx.db
        .query("media")
        .withIndex("by_assetId", q => q.eq("assetId", args.assetId))
        .filter(q => q.and(
            q.eq(q.field("albumId"), album._id),
            q.eq(q.field("createdBy"), profile._id),
        ))
        .first();
    if (existing) return;

    if (args.identifier.type === 'image' && !isValidObjectId(args.identifier.imageId)) {
        throw new ConvexError('Invalid image id');
    }
    if (args.identifier.type === 'image') {
        // An R2 image id may back exactly one media row; otherwise a member could
        // commit another row's image id and delete the victim's objects through it.
        const imageId = args.identifier.imageId;
        const claimed = await ctx.db.query('media')
            .withIndex('by_imageId', q => q.eq('identifier.imageId', imageId))
            .first();
        if (claimed) throw new ConvexError('Image is already attached to other media');
    }
    const thumbnail = args.thumbnail;
    if (thumbnail) {
        if (args.identifier.type !== 'image' || !isValidThumbnailId(args.identifier.imageId, thumbnail.thumbId)) {
            throw new ConvexError('Invalid thumbnail id');
        }
        assertValidSize(thumbnail.size, MAX_THUMBNAIL_BYTES);
    }
    if (args.identifier.type === 'video') {
        // A Stream uid may back exactly one media row; otherwise a member could attach
        // another album's video to their album (and play or delete it from there).
        const videoUid = args.identifier.videoUid;
        const claimed = await ctx.db.query('media')
            .withIndex('by_videoUid', q => q.eq('identifier.videoUid', videoUid))
            .first();
        if (claimed) throw new ConvexError('Video is already attached to other media');
    }
    const status = args.identifier.type === 'image' ? 'ready' as const : 'pending' as const;

    const mediaId = await ctx.db.insert("media", {
        albumId: album._id,
        createdBy: profile._id,
        assetId: args.assetId,
        filename: args.filename,
        identifier: args.identifier,
        size: args.size,
        ...(thumbnail
            ? { thumbId: thumbnail.thumbId, thumbSize: thumbnail.size, thumbMaxEdge: thumbnail.maxEdge }
            : {}),
        dateTaken: parseExifToEpoch(args.dateTaken),
        location: args.location,
        status,
        // Dual-write for older clients filtering `isDeleted`.
        isDeleted: false,
    });

    if (args.identifier.type === 'video') {
        // Don't rely on the account-wide Stream webhook reaching this deployment.
        await ctx.scheduler.runAfter(VIDEO_STATUS_POLL_DELAYS_MS[0], internal.cloudflare.syncVideoStatus, {
            videoUid: args.identifier.videoUid,
            attempt: 0,
        });
    }

    // Inbox: tell the rest of the album, off the commit's critical path.
    await ctx.scheduler.runAfter(0, internal.notifications.notifyMediaAdded, { mediaId });

    // ADR-0004: increment global storage usage on commit (original + thumbnail).
    await adjustStorageUsed(ctx, profile._id, (args.size ?? 0) + (thumbnail?.size ?? 0));

    const pin = !!args.setThumbnail;
    if (pin || (album.isDynamicThumbnail && status === 'ready')) {
        // Pending videos wait for the Stream webhook before becoming cover.
        if (status === 'ready') {
            const media = await ctx.db.get(mediaId);
            if (media) {
                await ctx.db.patch(album._id, {
                    cover: coverFromMedia(media),
                    // Dual-write for older clients still reading `thumbnail`.
                    thumbnail: mediaId,
                    ...(pin ? { isDynamicThumbnail: false } : {}),
                    updatedAt: Date.now(),
                });
                await syncPublicCover(ctx, album._id, album.cover);
            }
        } else if (pin) {
            // Pin requested but not ready yet — flip mode; cover set when ready.
            await ctx.db.patch(album._id, {
                isDynamicThumbnail: false,
                updatedAt: Date.now(),
            });
        }
    }
}

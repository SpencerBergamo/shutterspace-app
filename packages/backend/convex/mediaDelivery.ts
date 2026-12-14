/// <reference types="node" />
"use node";

import { ConvexError, v } from "convex/values";
import { api, internal } from "./_generated/api";
import { Id } from "./_generated/dataModel";
import { action } from "./_generated/server";
import { signStreamDeliveryUrl } from "./cloudflare";
import {
    imageDeliveryVariantValidator,
    MEDIA_DELIVERY_BATCH_LIMIT,
    mediaDeliveryEntryValidator,
    selectImageObjectId,
} from "./lib/mediaDelivery";
import { signGalleryImageUrl } from "./r2";

type MediaDeliveryEntry = {
    mediaId: Id<"media">;
    kind: "image" | "video_thumbnail";
    url: string;
    expiresAt: number;
};

/**
 * Batch-mint signed delivery URLs for a page of gallery media.
 *
 * Security:
 * - membership checked once for the album
 * - each media ID is resolved server-side and must belong to the album
 * - client-supplied R2 keys / Stream UIDs are never trusted
 *
 * Docs:
 * - https://docs.convex.dev/functions/actions
 * - https://developers.cloudflare.com/r2/api/s3/presigned-urls/
 * - https://developers.cloudflare.com/stream/viewing-videos/securing-your-stream/
 */
export const getMediaDeliveryUrls = action({
    args: {
        albumId: v.id("albums"),
        mediaIds: v.array(v.id("media")),
        /**
         * Video thumbnail size. Omitted = full size, which is what older app
         * builds expect (they reuse it as the viewer poster). New builds send
         * "grid" for a height-limited still.
         */
        videoThumbnail: v.optional(v.union(v.literal("grid"), v.literal("full"))),
        /**
         * Image size. Omitted = the original, which is what older app builds
         * expect. New builds send "thumb" for grid tiles (falls back to the
         * original for rows without a thumbnail) and "full" for the viewer.
         */
        imageVariant: v.optional(imageDeliveryVariantValidator),
    },
    returns: v.array(mediaDeliveryEntryValidator),
    handler: async (ctx, { albumId, mediaIds, videoThumbnail, imageVariant }): Promise<MediaDeliveryEntry[]> => {
        if (mediaIds.length === 0) return [];
        if (mediaIds.length > MEDIA_DELIVERY_BATCH_LIMIT) {
            throw new ConvexError(
                `Too many media IDs (max ${MEDIA_DELIVERY_BATCH_LIMIT})`,
            );
        }

        const membership = await ctx.runQuery(api.albumMembers.getMembership, { albumId });
        if (!membership || membership === "not-a-member") {
            throw new ConvexError("Not a member of this album");
        }

        const resolved: Array<{
            mediaId: Id<"media">;
            kind: "image" | "video";
            objectId: string;
            thumbObjectId?: string;
        }> = await ctx.runQuery(internal.media.resolveMediaForDelivery, {
            albumId,
            mediaIds,
        });

        const entries: MediaDeliveryEntry[] = await Promise.all(
            resolved.map(async (item): Promise<MediaDeliveryEntry> => {
                if (item.kind === "image") {
                    const { url, expiresAt } = await signGalleryImageUrl(
                        albumId,
                        selectImageObjectId(item, imageVariant),
                    );
                    return {
                        mediaId: item.mediaId,
                        kind: "image",
                        url,
                        expiresAt,
                    };
                }

                const { url, expiresAt } = await signStreamDeliveryUrl(
                    item.objectId,
                    videoThumbnail === "grid" ? "thumbnail" : "poster",
                );
                return {
                    mediaId: item.mediaId,
                    kind: "video_thumbnail",
                    url,
                    expiresAt,
                };
            }),
        );

        return entries;
    },
});

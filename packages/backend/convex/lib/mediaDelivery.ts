import { v } from "convex/values";

/** Signed URL lifetime for R2 GETs and Stream JWT delivery tokens. */
export const MEDIA_DELIVERY_URL_TTL_SECONDS = 3600;

/** Max media IDs accepted by one batch delivery action (matches gallery page size). */
export const MEDIA_DELIVERY_BATCH_LIMIT = 60;

export const mediaDeliveryKindValidator = v.union(
    v.literal("image"),
    v.literal("video_thumbnail"),
);

export const mediaDeliveryEntryValidator = v.object({
    mediaId: v.id("media"),
    kind: mediaDeliveryKindValidator,
    url: v.string(),
    expiresAt: v.number(),
});

export const resolvedMediaForDeliveryValidator = v.object({
    mediaId: v.id("media"),
    kind: v.union(v.literal("image"), v.literal("video")),
    objectId: v.string(),
    /** Image rows only: the grid thumbnail's object id, when one was uploaded. */
    thumbObjectId: v.optional(v.string()),
});

/**
 * Which image object `getMediaDeliveryUrls` signs:
 * - "thumb": the thumbnail (1200px, ~400px on older uploads), or the original when the row has none (legacy)
 * - "full":  the original (also what an omitted argument means, for older app builds)
 */
export type ImageDeliveryVariant = "thumb" | "full";

export const imageDeliveryVariantValidator = v.union(
    v.literal("thumb"),
    v.literal("full"),
);

/** R2 object id to sign for an image, given the requested variant. Pure. */
export function selectImageObjectId(
    item: { objectId: string; thumbObjectId?: string },
    variant: ImageDeliveryVariant | undefined,
): string {
    if (variant === "thumb" && item.thumbObjectId) return item.thumbObjectId;
    return item.objectId;
}

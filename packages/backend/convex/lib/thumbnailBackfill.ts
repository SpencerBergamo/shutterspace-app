import { Doc } from "../_generated/dataModel";
import { galleryObjectKey, isValidObjectId, isThumbnailObjectId, thumbnailObjectId } from "./albumCover";

/**
 * 1.2.0: one-off backfill of grid thumbnails for images uploaded before #11.
 * Pure helpers shared by `convex/thumbnailBackfill.ts` and its tests. The
 * Cloudflare Worker in tools/thumb-backfill does the image work.
 */

/** Media rows scanned per `/thumb-backfill/list` page. Small, so one Worker run stays well under its subrequest limit (~4 per thumbnail). */
export const THUMB_BACKFILL_SCAN_PAGE = 25;

/** Long-edge limit the Worker makes thumbnails at (THUMB_LONG_EDGE in tools/thumb-backfill). */
export const THUMB_BACKFILL_MAX_EDGE = 1200;

/** Shared-secret header the backfill Worker sends; value is `THUMB_BACKFILL_SECRET`. */
export const THUMB_BACKFILL_SECRET_HEADER = "X-Thumb-Backfill-Secret";

/** What the Worker needs to make one thumbnail: R2 keys are computed here, never by the caller. */
export type ThumbnailBackfillItem = {
    mediaId: Doc<"media">["_id"];
    sourceKey: string;
    thumbKey: string;
    thumbId: string;
};

/** True for a live gallery image that has no thumbnail and a well-formed object id. */
export function needsThumbnailBackfill(
    media: Pick<Doc<"media">, "identifier" | "thumbId" | "isDeleted">,
): boolean {
    if (media.isDeleted) return false;
    if (media.identifier.type !== "image") return false;
    if (media.thumbId) return false;
    const { imageId } = media.identifier;
    return isValidObjectId(imageId) && !isThumbnailObjectId(imageId);
}

export function thumbnailBackfillItem(media: Doc<"media">): ThumbnailBackfillItem | null {
    if (!needsThumbnailBackfill(media) || media.identifier.type !== "image") return null;
    const thumbId = thumbnailObjectId(media.identifier.imageId);
    return {
        mediaId: media._id,
        sourceKey: galleryObjectKey(media.albumId, media.identifier.imageId),
        thumbKey: galleryObjectKey(media.albumId, thumbId),
        thumbId,
    };
}

/** Constant-time string comparison for the shared secret. */
export function secretsMatch(given: string | null, expected: string | undefined): boolean {
    if (!given || !expected) return false;
    const a = new TextEncoder().encode(given);
    const b = new TextEncoder().encode(expected);
    let diff = a.length ^ b.length;
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
        diff |= (a[i % a.length] ?? 0) ^ (b[i % b.length] ?? 0);
    }
    return diff === 0;
}

import { v } from "convex/values";
import { Doc, Id } from "../_generated/dataModel";
import { MutationCtx, QueryCtx } from "../_generated/server";

/** Stable R2 filename for custom album covers (always JPEG). */
export const CUSTOM_COVER_IMAGE_ID = "cover.jpg";

export const albumCoverValidator = v.union(
    v.object({
        type: v.literal("image"),
        imageId: v.string(),
        width: v.number(),
        height: v.number(),
        size: v.optional(v.number()),
        mediaId: v.optional(v.id("media")),
    }),
    v.object({
        type: v.literal("video"),
        videoUid: v.string(),
        duration: v.number(),
        width: v.optional(v.number()),
        height: v.optional(v.number()),
        mediaId: v.optional(v.id("media")),
    }),
);

export type AlbumCover = Doc<"albums">["cover"];

export function coverObjectKey(albumId: Id<"albums">): string {
    return `album/${albumId}/${CUSTOM_COVER_IMAGE_ID}`;
}

/**
 * Object ids we mint are `<uuid>.<ext>` (see r2.prepareImageUpload). Anything else
 * (slashes, `..`, odd characters) must never reach an R2 key.
 */
export function isValidObjectId(id: string): boolean {
    return /^[A-Za-z0-9-]{1,64}\.[a-z0-9]{1,5}$/.test(id);
}

export function galleryObjectKey(albumId: Id<"albums">, imageId: string): string {
    return `album/${albumId}/${imageId}`;
}

const THUMBNAIL_SUFFIX = "-thumb.jpg";

/**
 * The grid thumbnail's object id, derived from its original's id
 * (`<uuid>.heic` → `<uuid>-thumb.jpg`). Deriving it (rather than accepting any id)
 * means a media row can only ever point at its own thumbnail, never at another
 * object in the album that deleting the row would then remove.
 */
export function thumbnailObjectId(imageId: string): string {
    const dot = imageId.lastIndexOf(".");
    const stem = dot === -1 ? imageId : imageId.slice(0, dot);
    return `${stem}${THUMBNAIL_SUFFIX}`;
}

export function isThumbnailObjectId(id: string): boolean {
    return id.endsWith(THUMBNAIL_SUFFIX);
}

/** True when `thumbId` is a well-formed thumbnail id for the original `imageId`. */
export function isValidThumbnailId(imageId: string, thumbId: string): boolean {
    return (
        isValidObjectId(imageId) &&
        !isThumbnailObjectId(imageId) &&
        isValidObjectId(thumbId) &&
        thumbId === thumbnailObjectId(imageId)
    );
}

/** Every R2 object a gallery image row owns (original, plus thumbnail when present). */
export function galleryObjectKeysForMedia(
    media: Pick<Doc<"media">, "albumId" | "identifier" | "thumbId">,
): string[] {
    if (media.identifier.type !== "image") return [];
    const keys = [galleryObjectKey(media.albumId, media.identifier.imageId)];
    if (media.thumbId) keys.push(galleryObjectKey(media.albumId, media.thumbId));
    return keys;
}

export function isCustomCoverObject(
    cover: NonNullable<AlbumCover>,
): cover is Extract<NonNullable<AlbumCover>, { type: "image" }> {
    return cover.type === "image" && cover.imageId === CUSTOM_COVER_IMAGE_ID;
}

/** Build a denormalized cover from a gallery media row. */
export function coverFromMedia(media: Doc<"media">): NonNullable<AlbumCover> {
    if (media.identifier.type === "image") {
        return {
            type: "image",
            imageId: media.identifier.imageId,
            width: media.identifier.width,
            height: media.identifier.height,
            size: media.size,
            mediaId: media._id,
        };
    }

    return {
        type: "video",
        videoUid: media.identifier.videoUid,
        duration: media.identifier.duration,
        width: media.identifier.width,
        height: media.identifier.height,
        mediaId: media._id,
    };
}

export function coverCacheKey(cover: NonNullable<AlbumCover>): string {
    if (cover.type === "image") {
        return cover.mediaId ? `${cover.imageId}:${cover.mediaId}` : cover.imageId;
    }
    return cover.mediaId ? `${cover.videoUid}:${cover.mediaId}` : cover.videoUid;
}

/** Latest ready media for dynamic cover fallback / repoint. */
export async function getLatestReadyMedia(
    ctx: QueryCtx | MutationCtx,
    albumId: Id<"albums">,
    excludeMediaId?: Id<"media">,
): Promise<Doc<"media"> | null> {
    const media = await ctx.db
        .query("media")
        .withIndex("by_albumId", (q) => q.eq("albumId", albumId))
        .order("desc")
        .collect();

    for (const m of media) {
        if (excludeMediaId && m._id === excludeMediaId) continue;
        if (m.status !== "ready") continue;
        return m;
    }
    return null;
}

export async function patchCoverFromLatestReady(
    ctx: MutationCtx,
    albumId: Id<"albums">,
    excludeMediaId?: Id<"media">,
): Promise<void> {
    const latest = await getLatestReadyMedia(ctx, albumId, excludeMediaId);
    await ctx.db.patch(albumId, {
        cover: latest ? coverFromMedia(latest) : undefined,
        // Dual-write for older clients still reading `thumbnail`.
        thumbnail: latest?._id,
        updatedAt: Date.now(),
    });
}

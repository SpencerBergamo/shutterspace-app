import { ConvexError } from "convex/values";
import { Doc, Id } from "../_generated/dataModel";
import { QueryCtx } from "../_generated/server";
import { albumIsVisible } from "./albumLifecycle";
import { getMembershipRole } from "./auth";

/**
 * One media item of an album, for deep links into the viewer (`media.getMediaById`).
 *
 * Authorization matches `paginateMedia`: the caller must be an active member (or the
 * Host) of a visible album. Returns null when the media is missing, soft-deleted, or
 * belongs to a different album. A cross-album ID gets the same null as a missing one,
 * so the response never confirms that the ID exists elsewhere.
 */
export async function getAlbumMediaById(
    ctx: QueryCtx,
    albumId: Id<"albums">,
    mediaId: Id<"media">,
): Promise<Doc<"media"> | null> {
    const membership = await getMembershipRole(ctx, albumId);
    if (membership === "not-a-member") throw new ConvexError("You are not a member of this album");

    const album = await ctx.db.get(albumId);
    if (!album || !albumIsVisible(album)) throw new ConvexError("Album not found");

    const media = await ctx.db.get(mediaId);
    if (!media || media.albumId !== albumId || media.isDeleted === true) return null;
    return media;
}

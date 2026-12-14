import { internal } from "../_generated/api";
import { Id } from "../_generated/dataModel";
import { MutationCtx } from "../_generated/server";
import { AlbumCover } from "./albumCover";
import { coverSourceChanged, currentPublicCoverRevision } from "./publicCover";

/**
 * Issue #13: call after a mutation has patched `album.cover`, passing the cover it
 * had before. When the source changed, bumps the revision, clears the stale public
 * key (clients fall back to getAlbumCoverUrl until the new copy lands), deletes the
 * old public object, and schedules the copy. The copy runs in an action so the
 * calling mutation (e.g. an upload commit) isn't slowed down.
 */
export async function syncPublicCover(
    ctx: MutationCtx,
    albumId: Id<"albums">,
    previousCover: AlbumCover | null | undefined,
    options: { force?: boolean } = {},
): Promise<void> {
    const album = await ctx.db.get(albumId);
    if (!album) return;
    if (!coverSourceChanged(previousCover, album.cover, options.force)) return;

    const revision = currentPublicCoverRevision(album) + 1;
    const staleKey = album.publicCoverKey;
    await ctx.db.patch(albumId, { publicCoverRevision: revision, publicCoverKey: undefined });

    if (staleKey) {
        await ctx.scheduler.runAfter(0, internal.r2.deletePublicCoverObject, { albumId, objectKey: staleKey });
    }
    if (album.cover) {
        await ctx.scheduler.runAfter(0, internal.r2.publishAlbumCover, { albumId, revision });
    }
}

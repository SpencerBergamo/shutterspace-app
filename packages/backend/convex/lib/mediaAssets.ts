import { internal } from "../_generated/api";
import { Doc } from "../_generated/dataModel";
import { ActionCtx } from "../_generated/server";
import { galleryObjectKeysForMedia } from "./albumCover";

/**
 * Delete the R2 objects (original + thumbnail) or Stream video behind one media
 * row. Both deletes are idempotent, so purges may delete assets first and the doc
 * after: a crash in between leaves a doc that the retry cleans up, never an
 * orphaned file.
 */
export async function deleteMediaAssets(
    ctx: ActionCtx,
    media: Pick<Doc<"media">, "albumId" | "identifier" | "thumbId">,
): Promise<void> {
    if (media.identifier.type === "image") {
        for (const objectKey of galleryObjectKeysForMedia(media)) {
            await ctx.runAction(internal.r2.deleteObject, { objectKey });
        }
    } else {
        await ctx.runAction(internal.cloudflare.deleteVideo, { videoUID: media.identifier.videoUid });
    }
}

"use node";

import {
    AbortMultipartUploadCommand,
    CompleteMultipartUploadCommand,
    CreateMultipartUploadCommand,
    DeleteObjectCommand,
    GetObjectCommand,
    HeadObjectCommand,
    ListPartsCommand,
    S3Client,
    UploadPartCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { ConvexError, v } from "convex/values";
import { v4 as uuidv4 } from "uuid";
import { api, internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { action, internalAction, type ActionCtx } from "./_generated/server";
import { copyVideoToStream, lookupStreamVideo } from "./cloudflare";
import { assertValidSize, assertValidVideoDuration, MAX_VIDEO_BYTES } from "./lib/uploadPolicy";
import {
    missingVideoParts,
    PART_URL_TTL_SECONDS,
    VIDEO_PART_BYTES,
    VIDEO_UPLOAD_MAX_AGE_MS,
    videoPartSizes,
    videoUploadPollDelay,
} from "./lib/videoUpload";

/**
 * Background video uploads.
 *
 * The phone's OS sends the video to R2 in independent parts (S3 multipart), in any order
 * and without the app running. Once all parts are in, this joins them, has Stream copy the
 * video, and adds it to the album: when the app asks (`prepare`), or on its own (`poll`).
 * The R2 copy is temporary.
 */

const BUCKET = "uploads";
/** How long Stream gets to fetch the joined video. */
const SOURCE_URL_TTL_SECONDS = 24 * 60 * 60;
const CLEANUP_DELAY_MS = 10 * 60_000;

const s3 = new S3Client({
    region: "auto",
    endpoint: `https://${process.env.CLOUDFLARE_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID!,
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
    },
});

type Upload = Doc<"videoUploads">;
type FinishResult = "done" | "finishing" | "uploading";
type ReceivedPart = { partNumber: number; size: number; etag: string };

/**
 * Starts or continues uploading a video, and finishes it once every part is in. Safe to call
 * any number of times per `assetId`:
 * - `uploading`: PUT the `missing` parts, then call again
 * - `finishing`: nothing left to send; call again shortly
 * - `done`: it's in the album
 */
export const prepare = action({
    args: {
        albumId: v.id("albums"),
        assetId: v.string(),
        filename: v.string(),
        size: v.number(),
        durationMs: v.optional(v.number()),
        width: v.optional(v.number()),
        height: v.optional(v.number()),
        dateTaken: v.optional(v.string()),
    },
    returns: v.union(
        v.object({ state: v.literal("done") }),
        v.object({ state: v.literal("finishing") }),
        v.object({
            state: v.literal("uploading"),
            uploadId: v.string(),
            partBytes: v.number(),
            missing: v.array(v.object({ index: v.number(), url: v.string() })),
        }),
    ),
    handler: async (ctx, args): Promise<
        | { state: "done" }
        | { state: "finishing" }
        | { state: "uploading"; uploadId: string; partBytes: number; missing: { index: number; url: string }[] }
    > => {
        const { albumId, assetId, filename, size, durationMs, width, height, dateTaken } = args;
        const mine: { inAlbum: boolean; upload: Upload | null } =
            await ctx.runQuery(internal.videoUploadRows.findMine, { albumId, assetId });
        if (mine.inAlbum) return { state: "done" };

        assertValidSize(size, MAX_VIDEO_BYTES);
        assertValidVideoDuration(durationMs);
        const membership = await ctx.runQuery(api.albumMembers.getMembership, { albumId });
        if (!membership || membership === "not-a-member") throw new ConvexError("Not a member of this album");
        await ctx.runQuery(internal.albums.assertAlbumAcceptsUploads, { albumId });

        const existing = mine.upload;
        if (existing) {
            const usable = existing.size === size && Date.now() - existing._creationTime < VIDEO_UPLOAD_MAX_AGE_MS;
            if (usable) {
                const result = await finish(ctx, existing._id);
                if (result !== "uploading") return { state: result };
                const received = await listReceived(existing);
                if (received) return await uploadInstructions(existing, received);
            }
            await discard(ctx, existing);
        }

        const key = `video-uploads/${albumId}/${uuidv4()}`;
        const { UploadId } = await s3.send(new CreateMultipartUploadCommand({ Bucket: BUCKET, Key: key }));
        if (!UploadId) throw new Error("R2 didn't return an upload id");
        const id: Id<"videoUploads"> = await ctx.runMutation(internal.videoUploadRows.create, {
            albumId,
            assetId,
            filename,
            size,
            duration: durationMs ?? 0,
            width,
            height,
            dateTaken,
            partBytes: VIDEO_PART_BYTES,
            key,
            r2UploadId: UploadId,
        });
        return await uploadInstructions({ _id: id, size, partBytes: VIDEO_PART_BYTES, key, r2UploadId: UploadId }, []);
    },
});

/** Finishes uploads whose parts arrived while the app wasn't running, and drops abandoned ones. */
export const poll = internalAction({
    args: { id: v.id("videoUploads") },
    returns: v.null(),
    handler: async (ctx, { id }) => {
        const upload: Upload | null = await ctx.runQuery(internal.videoUploadRows.get, { id });
        if (!upload || upload.status === "done") return null;
        const age = Date.now() - upload._creationTime;

        let result: FinishResult = "uploading";
        try {
            result = await finish(ctx, id);
        } catch (error) {
            // Refused for good (`finish` already cleaned up).
            if (error instanceof ConvexError) return null;
            console.warn("Finishing a video upload failed; will retry", id, error);
        }
        if (result === "done") return null;
        if (age > VIDEO_UPLOAD_MAX_AGE_MS) {
            await discard(ctx, upload);
            return null;
        }
        await ctx.scheduler.runAfter(videoUploadPollDelay(age), internal.videoUploads.poll, { id });
        return null;
    },
});

/** Deletes the temporary R2 copy once Stream has fetched it. */
export const cleanup = internalAction({
    args: { id: v.id("videoUploads") },
    returns: v.null(),
    handler: async (ctx, { id }) => {
        const upload: Upload | null = await ctx.runQuery(internal.videoUploadRows.get, { id });
        if (!upload) return null;
        try {
            const video = upload.streamUid ? await lookupStreamVideo(upload.streamUid) : { found: false as const };
            const fetching = video.found && (!video.state || ["pendingupload", "downloading", "queued"].includes(video.state));
            const expired = Date.now() - upload._creationTime > VIDEO_UPLOAD_MAX_AGE_MS + SOURCE_URL_TTL_SECONDS * 1000;
            if (!fetching || expired) {
                await s3.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: upload.key }));
                await ctx.runMutation(internal.videoUploadRows.remove, { id });
                return null;
            }
        } catch (error) {
            console.warn("Video upload cleanup failed; will retry", id, error);
        }
        await ctx.scheduler.runAfter(CLEANUP_DELAY_MS, internal.videoUploads.cleanup, { id });
        return null;
    },
});

/**
 * If all parts are in: joins them, copies the video to Stream and adds it to the album.
 * Each step can be repeated, so a crash halfway is picked up by the next call.
 */
async function finish(ctx: ActionCtx, id: Id<"videoUploads">): Promise<FinishResult> {
    const before: Upload | null = await ctx.runQuery(internal.videoUploadRows.get, { id });
    if (!before) return "uploading";
    if (before.status === "done") return "done";
    let received: ReceivedPart[] | null = null;
    if (!before.streamUid) {
        received = await listReceived(before);
        if (received && missingVideoParts(before.size, before.partBytes, received).length > 0) return "uploading";
    }

    if (!(await ctx.runMutation(internal.videoUploadRows.claim, { id }))) return "finishing";
    // Read again: whoever held the claim before may have got further.
    const upload: Upload | null = await ctx.runQuery(internal.videoUploadRows.get, { id });
    if (!upload) return "uploading";
    let streamUid = upload.streamUid;
    try {
        if (!streamUid) {
            if (!(await joinParts(upload, received))) {
                await ctx.runMutation(internal.videoUploadRows.release, { id });
                return "uploading";
            }
            const url = await getSignedUrl(
                s3,
                new GetObjectCommand({ Bucket: BUCKET, Key: upload.key }),
                { expiresIn: SOURCE_URL_TTL_SECONDS },
            );
            streamUid = await copyVideoToStream(url, upload.filename);
            await ctx.runMutation(internal.videoUploadRows.setStreamUid, { id, streamUid });
        }
        await ctx.runMutation(internal.videoUploadRows.commit, { id });
    } catch (error) {
        if (error instanceof ConvexError) {
            // The album no longer takes this video: it must not linger anywhere.
            await discard(ctx, { ...upload, streamUid });
        } else {
            await ctx.runMutation(internal.videoUploadRows.release, { id });
        }
        throw error;
    }
    await ctx.scheduler.runAfter(CLEANUP_DELAY_MS, internal.videoUploads.cleanup, { id });
    return "done";
}

/** The parts R2 has, or null when the upload isn't open any more (already joined, or expired). */
async function listReceived(upload: Pick<Upload, "key" | "r2UploadId">): Promise<ReceivedPart[] | null> {
    try {
        const { Parts } = await s3.send(
            new ListPartsCommand({ Bucket: BUCKET, Key: upload.key, UploadId: upload.r2UploadId }),
        );
        return (Parts ?? []).map((part) => ({
            partNumber: part.PartNumber ?? 0,
            size: part.Size ?? 0,
            etag: part.ETag ?? "",
        }));
    } catch (error) {
        if (error instanceof Error && error.name === "NoSuchUpload") return null;
        throw error;
    }
}

/** Joins the parts into one object. False if there's nothing to join and no joined object either. */
async function joinParts(upload: Upload, received: ReceivedPart[] | null): Promise<boolean> {
    if (received) {
        try {
            await s3.send(new CompleteMultipartUploadCommand({
                Bucket: BUCKET,
                Key: upload.key,
                UploadId: upload.r2UploadId,
                MultipartUpload: {
                    Parts: [...received]
                        .sort((a, b) => a.partNumber - b.partNumber)
                        .map(({ partNumber, etag }) => ({ PartNumber: partNumber, ETag: etag })),
                },
            }));
            return true;
        } catch (error) {
            // Joined by an earlier attempt that died before saying so.
            if (!(error instanceof Error && error.name === "NoSuchUpload")) throw error;
        }
    }
    try {
        const head = await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: upload.key }));
        return head.ContentLength === upload.size;
    } catch (error) {
        if (error instanceof Error && error.name === "NotFound") return false;
        throw error;
    }
}

async function uploadInstructions(
    upload: Pick<Upload, "_id" | "size" | "partBytes" | "key" | "r2UploadId">,
    received: ReceivedPart[],
) {
    const sizes = videoPartSizes(upload.size, upload.partBytes);
    const missing = await Promise.all(
        missingVideoParts(upload.size, upload.partBytes, received).map(async (index) => ({
            index,
            url: await getSignedUrl(
                s3,
                new UploadPartCommand({
                    Bucket: BUCKET,
                    Key: upload.key,
                    UploadId: upload.r2UploadId,
                    PartNumber: index + 1,
                    ContentLength: sizes[index],
                }),
                { expiresIn: PART_URL_TTL_SECONDS },
            ),
        })),
    );
    return { state: "uploading" as const, uploadId: upload._id as string, partBytes: upload.partBytes, missing };
}

/** Removes every trace of an upload that won't be finished. */
async function discard(ctx: ActionCtx, upload: Upload) {
    await s3
        .send(new AbortMultipartUploadCommand({ Bucket: BUCKET, Key: upload.key, UploadId: upload.r2UploadId }))
        .catch((error) => {
            if (!(error instanceof Error && error.name === "NoSuchUpload")) throw error;
        });
    await s3.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: upload.key }));
    if (upload.streamUid) await ctx.runAction(internal.cloudflare.deleteVideo, { videoUID: upload.streamUid });
    await ctx.runMutation(internal.videoUploadRows.remove, { id: upload._id });
}

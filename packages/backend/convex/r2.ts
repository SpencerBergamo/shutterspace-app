/// <reference types="node" />
'use node';

import {
    CopyObjectCommand,
    DeleteObjectCommand,
    GetObjectCommand,
    ListObjectsV2Command,
    PutObjectCommand,
    S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { ConvexError, v } from "convex/values";
import { v4 as uuidv4 } from 'uuid';
import { api, internal } from "./_generated/api";
import { Id } from "./_generated/dataModel";
import { action, internalAction } from "./_generated/server";
import {
    CUSTOM_COVER_IMAGE_ID,
    coverObjectKey,
    galleryObjectKey,
    isThumbnailObjectId,
    thumbnailObjectId,
} from "./lib/albumCover";
import { MEDIA_DELIVERY_URL_TTL_SECONDS } from "./lib/mediaDelivery";
import {
    COVERS_BUCKET,
    isValidPublicCoverKey,
    PUBLIC_COVER_CACHE_CONTROL,
    publicCoverObjectKey,
    publicCoverPrefix,
    type PublicCoverSource,
} from "./lib/publicCover";
import { signStreamDeliveryUrl } from "./cloudflare";
import { isValidObjectId } from "./lib/albumCover";
import {
    assertAllowedImage,
    assertValidSize,
    MAX_IMAGE_BYTES,
    MAX_THUMBNAIL_BYTES,
    THUMBNAIL_CONTENT_TYPE,
} from "./lib/uploadPolicy";

const s3 = new S3Client({
    region: 'auto',
    endpoint: `https://${process.env.CLOUDFLARE_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID!,
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
    },
});

/** Mint a signed GET for a gallery image. Pure CPU; safe to call in a batch. */
export async function signGalleryImageUrl(
    albumId: Id<"albums">,
    imageId: string,
): Promise<{ url: string; expiresAt: number }> {
    const expiresAt = Date.now() + MEDIA_DELIVERY_URL_TTL_SECONDS * 1000;
    const url = await getSignedUrl(s3, new GetObjectCommand({
        Bucket: "uploads",
        Key: galleryObjectKey(albumId, imageId),
    }), { expiresIn: MEDIA_DELIVERY_URL_TTL_SECONDS });

    return { url, expiresAt };
}

export const prepareImageUpload = action({
    args: {
        albumId: v.id('albums'),
        filename: v.string(),
        contentType: v.string(),
        extension: v.string(),
        /** Exact byte size. Required: it's checked against the quota and signed into the URL. */
        incomingSize: v.number(),
    },
    handler: async (ctx, { albumId, contentType: rawContentType, extension: rawExtension, incomingSize }): Promise<{ uploadUrl: string, imageId: string, contentType: string }> => {
        const { extension, contentType } = assertAllowedImage(rawExtension, rawContentType);
        assertValidSize(incomingSize, MAX_IMAGE_BYTES);

        const membership = await ctx.runQuery(api.albumMembers.getMembership, { albumId });
        if (!membership || membership === 'not-a-member') throw new Error("Not a member of this album");

        await ctx.runQuery(internal.albums.assertAlbumAcceptsUploads, { albumId });
        await ctx.runQuery(internal.media.assertStorageWithinQuota, { incomingSize });

        const imageId = `${uuidv4()}.${extension}`;

        const uploadUrl = await getSignedUrl(s3, new PutObjectCommand({
            Bucket: "uploads",
            Key: galleryObjectKey(albumId, imageId),
            ContentType: contentType,
            // Signed into the URL: R2 rejects a body of any other length, so the size we
            // charged against the quota is the size that gets stored.
            ContentLength: incomingSize,
        }), { expiresIn: MEDIA_DELIVERY_URL_TTL_SECONDS });

        // The client must PUT with exactly this Content-Type (it's part of the signature).
        return { uploadUrl, imageId, contentType };
    }
})

/**
 * Signed PUT for an image's grid thumbnail (`<uuid>-thumb.jpg` next to the original).
 * Same gates as the original (membership, album accepting uploads), JPEG only, exact
 * size under the thumbnail cap. No quota check: thumbnails aren't billed to the user
 * (see `mediaStorageBytes`), and the original's upload already passed it. The key is derived from `imageId`,
 * so retries are idempotent (same key, overwritten), and an id that's already
 * committed to a media row is refused: thumbnails are only written before commit,
 * so no member can replace another member's committed thumbnail.
 */
export const prepareThumbnailUpload = action({
    args: {
        albumId: v.id('albums'),
        /** The original's id, as returned by `prepareImageUpload`. */
        imageId: v.string(),
        /** Exact byte size of the JPEG thumbnail; signed into the URL. */
        incomingSize: v.number(),
    },
    handler: async (ctx, { albumId, imageId, incomingSize }): Promise<{ uploadUrl: string, thumbId: string, contentType: string }> => {
        if (!isValidObjectId(imageId) || isThumbnailObjectId(imageId)) {
            throw new ConvexError("Invalid image id");
        }
        assertValidSize(incomingSize, MAX_THUMBNAIL_BYTES);

        const membership = await ctx.runQuery(api.albumMembers.getMembership, { albumId });
        if (!membership || membership === 'not-a-member') throw new Error("Not a member of this album");

        await ctx.runQuery(internal.albums.assertAlbumAcceptsUploads, { albumId });
        if (await ctx.runQuery(internal.media.isImageIdCommitted, { imageId })) {
            throw new ConvexError("Image already committed");
        }

        const thumbId = thumbnailObjectId(imageId);
        const uploadUrl = await getSignedUrl(s3, new PutObjectCommand({
            Bucket: "uploads",
            Key: galleryObjectKey(albumId, thumbId),
            ContentType: THUMBNAIL_CONTENT_TYPE,
            ContentLength: incomingSize,
        }), { expiresIn: MEDIA_DELIVERY_URL_TTL_SECONDS });

        return { uploadUrl, thumbId, contentType: THUMBNAIL_CONTENT_TYPE };
    }
})

export const prepareCoverUpload = action({
    args: {
        albumId: v.id('albums'),
        incomingSize: v.optional(v.number()),
    },
    handler: async (ctx, { albumId, incomingSize }): Promise<{ uploadUrl: string, imageId: string }> => {
        const membership = await ctx.runQuery(api.albumMembers.getMembership, { albumId });
        if (!membership || membership === 'not-a-member') throw new Error("Not a member of this album");

        await ctx.runQuery(internal.albums.assertAlbumAcceptsEdits, { albumId });
        await ctx.runQuery(internal.media.assertStorageWithinQuota, { incomingSize });

        const uploadUrl = await getSignedUrl(s3, new PutObjectCommand({
            Bucket: "uploads",
            Key: coverObjectKey(albumId),
            ContentType: "image/jpeg",
        }), { expiresIn: MEDIA_DELIVERY_URL_TTL_SECONDS });

        return { uploadUrl, imageId: CUSTOM_COVER_IMAGE_ID };
    },
})

export const copyCoverToGallery = internalAction({
    args: {
        albumId: v.id('albums'),
    },
    handler: async (_, { albumId }): Promise<string> => {
        const galleryImageId = `${uuidv4()}.jpg`;
        const sourceKey = coverObjectKey(albumId);
        const destKey = galleryObjectKey(albumId, galleryImageId);

        await s3.send(new CopyObjectCommand({
            Bucket: "uploads",
            CopySource: `uploads/${sourceKey}`,
            Key: destKey,
            ContentType: "image/jpeg",
            MetadataDirective: "REPLACE",
        }));

        return galleryImageId;
    },
})

export const deleteCoverObject = internalAction({
    args: { albumId: v.id('albums') },
    handler: async (_, { albumId }) => {
        await s3.send(new DeleteObjectCommand({
            Bucket: "uploads",
            Key: coverObjectKey(albumId),
        }));
    },
})

export const getImageURLInternally = internalAction({
    args: {
        albumId: v.id('albums'),
        imageId: v.string(),
    },
    returns: v.string(),
    handler: async (_, { albumId, imageId }) => {
        const { url } = await signGalleryImageUrl(albumId, imageId);
        return url;
    }
})

export const getImageURL = action({
    args: {
        albumId: v.id('albums'),
        imageId: v.string(),
    },
    returns: v.string(),
    handler: async (ctx, { albumId, imageId }): Promise<string> => {
        const membership = await ctx.runQuery(api.albumMembers.getMembership, { albumId });
        if (!membership || membership === 'not-a-member') {
            throw new ConvexError("Not a member of this album");
        }
        // Keep the key inside this album's prefix.
        if (!isValidObjectId(imageId)) throw new ConvexError("Invalid image id");

        const { url } = await signGalleryImageUrl(albumId, imageId);
        return url;
    },
})

export const prepareAvatarUpload = action({
    args: {
        extension: v.string(),
        contentType: v.string(),
    },
    handler: async (ctx, { extension: rawExtension, contentType: rawContentType }): Promise<{ uploadUrl: string, avatarKey: string, contentType: string }> => {
        const profile = await ctx.runQuery(api.profile.getProfile);
        if (!profile) throw new Error("Profile not found");

        // The avatar bucket is public: only ever sign real image types.
        const { extension, contentType } = assertAllowedImage(rawExtension, rawContentType);

        const avatarId = profile.avatarKey?.split('.')[0] ?? crypto.randomUUID();
        const avatarKey = `${avatarId}.${extension}`;

        const uploadUrl = await getSignedUrl(s3, new PutObjectCommand({
            Bucket: "avatar",
            Key: avatarKey,
            ContentType: contentType,
        }), { expiresIn: MEDIA_DELIVERY_URL_TTL_SECONDS });

        // The client must PUT with exactly this Content-Type (it's part of the signature).
        return { uploadUrl, avatarKey, contentType };
    }
})

/** ADR-0006: remove a deleted account's avatar from the public `avatar` bucket. */
export const deleteAvatarObject = internalAction({
    args: { avatarKey: v.string() },
    handler: async (_ctx, { avatarKey }) => {
        await s3.send(new DeleteObjectCommand({
            Bucket: "avatar",
            Key: avatarKey,
        }));
    },
})

/**
 * @deprecated Only used by the deprecated `albums.getAlbumCoverUrl` (older builds and
 * albums without a `publicCoverKey`). New clients load covers from the public bucket.
 */
export const getPublicObject = internalAction({
    args: { objectKey: v.string() },
    returns: v.string(),
    handler: async (_ctx, { objectKey }): Promise<string> => {
        return await getSignedUrl(s3, new GetObjectCommand({
            Bucket: "uploads",
            Key: objectKey,
        }), { expiresIn: MEDIA_DELIVERY_URL_TTL_SECONDS });
    }
})

/** Server-side copy within the uploads bucket (moving media between albums). */
export const copyObject = internalAction({
    args: { sourceKey: v.string(), destKey: v.string() },
    handler: async (_ctx, { sourceKey, destKey }) => {
        await s3.send(new CopyObjectCommand({
            Bucket: "uploads",
            CopySource: `uploads/${sourceKey}`,
            Key: destKey,
        }));
    },
})

export const deleteObject = internalAction({
    args: { objectKey: v.string() },
    handler: async (_ctx, { objectKey }) => {
        await s3.send(new DeleteObjectCommand({
            Bucket: "uploads",
            Key: objectKey,
        }))
    },
})

// -----------------------------------------------------------------------------
// Issue #13: public album covers (`covers` bucket, served at covers.shutterspace.app)
// -----------------------------------------------------------------------------

const JPEG_MAGIC = [0xff, 0xd8, 0xff];

function isJpeg(bytes: Uint8Array): boolean {
    return JPEG_MAGIC.every((b, i) => bytes[i] === b);
}

/** Write one cover object. Only ever called with an image content type we chose. */
async function putPublicCover(key: string, body: Uint8Array, contentType: string): Promise<void> {
    await s3.send(new PutObjectCommand({
        Bucket: COVERS_BUCKET,
        Key: key,
        Body: body,
        ContentType: contentType,
        CacheControl: PUBLIC_COVER_CACHE_CONTROL,
    }));
}

/** Copy the cover's bytes into the public bucket under `destKey`. */
async function writePublicCover(source: PublicCoverSource, destKey: string): Promise<void> {
    if (source.type === "stream") {
        const { url } = await signStreamDeliveryUrl(source.videoUid, "poster");
        const res = await fetch(url);
        if (!res.ok) throw new Error(`Stream poster fetch failed: ${res.status}`);
        const bytes = new Uint8Array(await res.arrayBuffer());
        if (bytes.byteLength === 0 || bytes.byteLength > MAX_IMAGE_BYTES) throw new Error("Stream poster has an invalid size");
        // Never trust a remote Content-Type for a public object: Stream posters are JPEG.
        if (!isJpeg(bytes)) throw new Error("Stream poster is not a JPEG");
        await putPublicCover(destKey, bytes, "image/jpeg");
        return;
    }

    try {
        // Same-account cross-bucket server-side copy; no bytes pass through Convex.
        await s3.send(new CopyObjectCommand({
            Bucket: COVERS_BUCKET,
            Key: destKey,
            CopySource: `uploads/${source.sourceKey}`,
            MetadataDirective: "REPLACE",
            ContentType: source.contentType,
            CacheControl: PUBLIC_COVER_CACHE_CONTROL,
        }));
        return;
    } catch (e) {
        console.warn("Cover CopyObject failed, falling back to GET+PUT", e);
    }

    const res = await s3.send(new GetObjectCommand({ Bucket: "uploads", Key: source.sourceKey }));
    if (!res.Body) throw new Error("Cover source has no body");
    const bytes = await res.Body.transformToByteArray();
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_IMAGE_BYTES) throw new Error("Cover source has an invalid size");
    await putPublicCover(destKey, bytes, source.contentType);
}

async function deleteCoversObject(objectKey: string): Promise<void> {
    await s3.send(new DeleteObjectCommand({ Bucket: COVERS_BUCKET, Key: objectKey }));
}

/**
 * Scheduled by `syncPublicCover` (and the backfill) after a cover change. Copies the
 * current cover into the public bucket under a fresh key, then stores the key only
 * if the album's cover hasn't changed since (revision guard); otherwise deletes its
 * own orphaned copy. Source and destination are derived server-side only.
 */
export const publishAlbumCover = internalAction({
    args: { albumId: v.id('albums'), revision: v.number() },
    handler: async (ctx, { albumId, revision }) => {
        const job = await ctx.runQuery(internal.albums.getPublicCoverJob, { albumId, revision });
        // Superseded, trashed, already published, or nothing publishable.
        if (!job) return;

        const extension = job.source.type === "stream" ? "jpg" : job.source.extension;
        const objectKey = publicCoverObjectKey(albumId, uuidv4(), extension);

        try {
            await writePublicCover(job.source, objectKey);
        } catch (e) {
            // e.g. the source was deleted or replaced meanwhile. Clients keep the
            // getAlbumCoverUrl fallback; the backfill can retry.
            console.error(`Failed to publish cover for album ${albumId}`, e);
            await deleteCoversObject(objectKey).catch(() => undefined);
            return;
        }

        const applied = await ctx.runMutation(internal.albums.finalizePublicCover, { albumId, revision, objectKey });
        if (!applied) await deleteCoversObject(objectKey);
    },
})

/** Delete one public cover object. Only keys we mint for this album are accepted. */
export const deletePublicCoverObject = internalAction({
    args: { albumId: v.id('albums'), objectKey: v.string() },
    handler: async (_ctx, { albumId, objectKey }) => {
        if (!isValidPublicCoverKey(objectKey, albumId)) {
            console.warn(`Refusing to delete non-cover key ${objectKey}`);
            return;
        }
        await deleteCoversObject(objectKey);
    },
})

/** Purge: delete every public cover object under the album's prefix (incl. orphans). */
export const deleteAlbumPublicCovers = internalAction({
    args: { albumId: v.id('albums') },
    handler: async (_ctx, { albumId }) => {
        const prefix = publicCoverPrefix(albumId);
        let continuationToken: string | undefined;
        do {
            const page = await s3.send(new ListObjectsV2Command({
                Bucket: COVERS_BUCKET,
                Prefix: prefix,
                ContinuationToken: continuationToken,
            }));
            for (const object of page.Contents ?? []) {
                if (object.Key && isValidPublicCoverKey(object.Key, albumId)) {
                    await deleteCoversObject(object.Key);
                }
            }
            continuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
        } while (continuationToken);
    },
})

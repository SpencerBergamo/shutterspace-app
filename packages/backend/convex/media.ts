import { paginationOptsValidator, PaginationResult } from "convex/server";
import { ConvexError, v } from "convex/values";
import { Media } from "../types/Media";
import { api, internal } from "./_generated/api";
import { Doc, Id } from "./_generated/dataModel";
import { action, internalMutation, internalQuery, mutation, MutationCtx, query, QueryCtx } from "./_generated/server";
import { deriveEffectiveRole, getCurrentProfile, getMembershipRole, requireMembership } from "./lib/auth";
import { canMoveMedia, deleteMediaSocialRows, requireMediaSocialAccess } from "./lib/mediaSocial";
import { parseExifToEpoch } from "./lib/dates";
import { albumAllowsUploads, albumIsLive } from "./lib/albumLifecycle";
import {
    coverFromMedia,
    galleryObjectKeysForMedia,
    isValidObjectId,
    isValidThumbnailId,
    isCustomCoverObject,
    getLatestReadyMedia,
    patchCoverFromLatestReady,
} from "./lib/albumCover";
import {
    MEDIA_DELIVERY_BATCH_LIMIT,
    resolvedMediaForDeliveryValidator,
} from "./lib/mediaDelivery";
import { selectMediaForDelivery } from "./lib/selectMediaForDelivery";
import { liveMediaInAlbum } from "./lib/mediaPagination";
import { getAlbumMediaById } from "./lib/mediaById";
import { VIDEO_STATUS_POLL_DELAYS_MS } from "./lib/streamStatus";
import {
    adjustStorageUsed,
    getBytesUsed,
    mediaStorageBytes,
    storageLimit,
    wouldExceedQuota,
} from "./lib/storage";
import { assertValidSize, MAX_THUMBNAIL_BYTES } from "./lib/uploadPolicy";
import { syncPublicCover } from "./lib/publicCoverSync";


// --------------------
// March 2 2026
// --------------------

export const paginateMedia = query({
    args: {
        albumId: v.id('albums'),
        paginationOpts: paginationOptsValidator,
        // Optional so older clients keep getting the newest-first gallery.
        view: v.optional(v.union(
            v.literal('recents'),
            v.literal('oldest'),
            v.literal('captured'),
            v.literal('mine'),
        )),
    },
    handler: async (ctx, { albumId, paginationOpts, view = 'recents' }): Promise<PaginationResult<Media>> => {
        const { profile } = await requireMembership(ctx, albumId);

        // ADR-0005: a trashed album's gallery stays readable until purge.
        const album = await ctx.db.get(albumId);
        if (!album) throw new ConvexError('Album not found');

        // Every view's index range excludes soft-deleted rows, so pages are always full.
        const media = ctx.db.query('media');
        switch (view) {
            case 'oldest':
                return await media
                    .withIndex('by_album_deleted', liveMediaInAlbum(albumId))
                    .order('asc')
                    .paginate(paginationOpts);
            case 'captured':
                return await media
                    .withIndex('by_album_deleted_taken', liveMediaInAlbum(albumId))
                    .order('desc')
                    .paginate(paginationOpts);
            case 'mine':
                return await media
                    .withIndex('by_album_createdBy_deleted', q => q
                        .eq('albumId', albumId)
                        .eq('createdBy', profile._id)
                        .lt('isDeleted', true))
                    .order('desc')
                    .paginate(paginationOpts);
            case 'recents':
                return await media
                    .withIndex('by_album_deleted', liveMediaInAlbum(albumId))
                    .order('desc')
                    .paginate(paginationOpts);
        }
    }
})

/**
 * A single media item for viewer deep links, so the route can render it without
 * paging through the album. Same authorization as `paginateMedia`; null when the
 * item is missing, soft-deleted, or not in `albumId`.
 */
export const getMediaById = query({
    args: {
        albumId: v.id('albums'),
        mediaId: v.id('media'),
    },
    handler: async (ctx, { albumId, mediaId }): Promise<Media | null> => {
        return await getAlbumMediaById(ctx, albumId, mediaId);
    }
})

/**
 * Resolve media docs for batch signing. Verifies every ID belongs to `albumId`
 * (throws on cross-album IDs). Skips missing, soft-deleted, and non-ready rows.
 */
export const resolveMediaForDelivery = internalQuery({
    args: {
        albumId: v.id("albums"),
        mediaIds: v.array(v.id("media")),
    },
    returns: v.array(resolvedMediaForDeliveryValidator),
    handler: async (ctx, { albumId, mediaIds }) => {
        if (mediaIds.length > MEDIA_DELIVERY_BATCH_LIMIT) {
            throw new ConvexError(
                `Too many media IDs (max ${MEDIA_DELIVERY_BATCH_LIMIT})`,
            );
        }

        // Trashed albums still deliver media, so members can save it (ADR-0005).
        const album = await ctx.db.get(albumId);
        if (!album) {
            throw new ConvexError("Album not found");
        }

        try {
            const rows = await Promise.all(mediaIds.map((mediaId) => ctx.db.get(mediaId)));
            return selectMediaForDelivery(albumId, rows);
        } catch (e) {
            throw new ConvexError(
                e instanceof Error ? e.message : "Failed to resolve media for delivery",
            );
        }
    },
});

// --------------------
// OLD
// --------------------

export const getMediaForAlbum = query({
    args: {
        albumId: v.id("albums"),
    }, handler: async (ctx, args) => {
        const membership = await getMembershipRole(ctx, args.albumId);
        if (!membership || membership === 'not-a-member') throw new Error('You are not a member of this album');

        return await ctx.db.query('media')
            .withIndex('by_albumId', q => q.eq('albumId', args.albumId))
            .order('desc')
            .collect();
    }
});

/**
 * The device asset ids (`assetId`: PHAsset localIdentifier on iOS, MediaStore URI on
 * Android) of everything the caller has uploaded to this album. The upload picker
 * marks these "Uploaded" so people don't add the same photo twice from one device.
 */
export const myAssetIdsInAlbum = query({
    args: { albumId: v.id("albums") },
    handler: async (ctx, { albumId }): Promise<string[]> => {
        const { profile } = await requireMembership(ctx, albumId);
        const rows = await ctx.db
            .query("media")
            .withIndex("by_album_createdBy", q => q.eq("albumId", albumId).eq("createdBy", profile._id))
            .collect();
        return rows.filter(m => m.isDeleted !== true).map(m => m.assetId);
    },
});

export const createMedia = mutation({
    args: {
        albumId: v.id('albums'),
        assetId: v.string(),
        filename: v.string(),
        identifier: v.union(
            v.object({
                type: v.literal('image'),
                imageId: v.string(),
                width: v.number(),
                height: v.number(),
            }),
            v.object({
                type: v.literal('video'),
                videoUid: v.string(),
                duration: v.number(),
                width: v.optional(v.number()),
                height: v.optional(v.number()),
            }),
        ),
        setThumbnail: v.optional(v.boolean()),
        /**
         * Images only: the grid thumbnail already PUT to R2 via
         * `r2.prepareThumbnailUpload`. Omitted by older clients and when the
         * client couldn't make one; delivery then falls back to the original.
         */
        thumbnail: v.optional(v.object({
            thumbId: v.string(),
            size: v.number(),
        })),
        /**
         * @deprecated Ignored. The server decides: images are `ready` (the R2 PUT already
         * succeeded), videos are `pending` until the Stream webhook. Kept optional so older
         * clients that still send it don't fail validation.
         */
        status: v.optional(v.union(
            v.literal('pending'),
            v.literal('ready'),
            v.literal('error'),
        )),

        size: v.optional(v.number()),
        // Accepts the EXIF DateTimeOriginal string from the client; normalized to
        // epoch ms before storage (ADR-0002).
        dateTaken: v.optional(v.string()),
        location: v.optional(v.object({
            lat: v.number(),
            lng: v.number(),
            name: v.optional(v.string()),
            address: v.optional(v.string()),
        })),
    },
    handler: async (ctx, args) => {
        const membership = await getMembershipRole(ctx, args.albumId);
        if (!membership || membership === 'not-a-member') throw new Error('You are not a member of this album');

        const album = await ctx.db.get(args.albumId);
        if (!album || !albumIsLive(album)) throw new Error('Album not found');
        if (!albumAllowsUploads(album)) {
            throw new Error('Album is archived and no longer accepts uploads');
        }

        const profile = await getCurrentProfile(ctx);
        if (!profile) throw new Error("User Profile Not Found");

        // Idempotent per (assetId, album, uploader): the client upload queue may retry a
        // commit whose acknowledgement was lost to a network drop. Don't insert a duplicate
        // row or double-count storage.
        const existing = await ctx.db
            .query("media")
            .withIndex("by_assetId", q => q.eq("assetId", args.assetId))
            .filter(q => q.and(
                q.eq(q.field("albumId"), args.albumId),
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
            albumId: args.albumId,
            createdBy: profile._id,
            assetId: args.assetId,
            filename: args.filename,
            identifier: args.identifier,
            size: args.size,
            ...(thumbnail
                ? { thumbId: thumbnail.thumbId, thumbSize: thumbnail.size, thumbExcludedFromUsage: true }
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

        // ADR-0004: increment global storage usage on commit. The original only: the
        // grid thumbnail isn't billed to the user (`thumbExcludedFromUsage` above).
        await adjustStorageUsed(ctx, profile._id, args.size ?? 0);

        const pin = !!args.setThumbnail;
        if (pin || (album.isDynamicThumbnail && status === 'ready')) {
            // Pending videos wait for the Stream webhook before becoming cover.
            if (status === 'ready') {
                const media = await ctx.db.get(mediaId);
                if (media) {
                    await ctx.db.patch(args.albumId, {
                        cover: coverFromMedia(media),
                        // Dual-write for older clients still reading `thumbnail`.
                        thumbnail: mediaId,
                        ...(pin ? { isDynamicThumbnail: false } : {}),
                        updatedAt: Date.now(),
                    });
                    await syncPublicCover(ctx, args.albumId, album.cover);
                }
            } else if (pin) {
                // Pin requested but not ready yet — flip mode; cover set when ready.
                await ctx.db.patch(args.albumId, {
                    isDynamicThumbnail: false,
                    updatedAt: Date.now(),
                });
            }
        }
    },
})

export const deleteMedia = action({
    args: {
        albumId: v.id('albums'),
        mediaId: v.id('media'),
    }, handler: async (ctx, { albumId, mediaId }) => {
        const profile = await ctx.runQuery(api.profile.getProfile);
        if (!profile) throw new Error("Profile not found");

        const membership = await ctx.runQuery(api.albumMembers.getMembership, { albumId });
        if (!membership || membership === 'not-a-member') throw new Error('You are not a member of this album');

        const { media, hostId } = await ctx.runQuery(internal.media.getMediaWithHost, { mediaId });

        // Authorization is scoped to `albumId`, so the media must actually live there.
        // Without this, a host/moderator of one album could delete any album's media.
        if (media.albumId !== albumId) throw new ConvexError("Media not found");

        // CONTEXT.md permission model: own media, or Host; Moderators may moderate any
        // non-Host content (including other moderators'), never the Host's.
        const isOwn = media.createdBy === profile._id;
        const canDelete =
            isOwn ||
            membership === 'host' ||
            (membership === 'moderator' && media.createdBy !== hostId);
        if (!canDelete) throw new ConvexError("You don't have permission to delete this media");

        await ctx.runMutation(internal.media.deleteMediaDoc, { mediaId });

        if (media.identifier.type === 'image') {
            // Original, then the grid thumbnail when the row has one.
            for (const objectKey of galleryObjectKeysForMedia(media)) {
                await ctx.runAction(internal.r2.deleteObject, { objectKey });
            }
        } else if (media.identifier.type === 'video') {
            await ctx.runAction(internal.cloudflare.deleteVideo, { videoUID: media.identifier.videoUid });
        }

    }
})

export const getMedia = internalQuery({
    args: { mediaId: v.id('media') },
    handler: async (ctx, { mediaId }) => {
        const media = await ctx.db.get(mediaId);
        if (!media) throw new Error("Media not found");

        return media;
    }
})

export const getMediaWithHost = internalQuery({
    args: { mediaId: v.id('media') },
    handler: async (ctx, { mediaId }) => {
        const media = await ctx.db.get(mediaId);
        if (!media) throw new ConvexError("Media not found");
        const album = await ctx.db.get(media.albumId);
        if (!album) throw new ConvexError("Album not found");
        return { media, hostId: album.hostId };
    }
})

/** Whether an R2 image id already backs a media row (gates thumbnail uploads). */
export const isImageIdCommitted = internalQuery({
    args: { imageId: v.string() },
    returns: v.boolean(),
    handler: async (ctx, { imageId }) => {
        const media = await ctx.db.query('media')
            .withIndex('by_imageId', q => q.eq('identifier.imageId', imageId))
            .first();
        return media !== null;
    },
})

/** Which album (if any) owns a Stream video; used to scope signed video URLs. */
export const getVideoOwner = internalQuery({
    args: { videoUid: v.string() },
    handler: async (ctx, { videoUid }): Promise<{ albumId: Id<'albums'>; status: string } | null> => {
        const media = await ctx.db.query('media')
            .withIndex('by_videoUid', q => q.eq('identifier.videoUid', videoUid))
            .first();
        if (!media || (media as { isDeleted?: boolean }).isDeleted) return null;
        return { albumId: media.albumId, status: media.status };
    }
})

export const listMediaForAlbum = internalQuery({
    args: { albumId: v.id('albums') },
    handler: async (ctx, { albumId }) => {
        return await ctx.db.query('media')
            .withIndex('by_albumId', q => q.eq('albumId', albumId))
            .collect();
    },
})

/**
 * ADR-0004: quota gate for upload-URL mint time. Throws if the authenticated
 * caller's projected usage would exceed their storage limit.
 */
export const assertStorageWithinQuota = internalQuery({
    args: { incomingSize: v.optional(v.number()) },
    handler: async (ctx, { incomingSize }) => {
        const identity = await ctx.auth.getUserIdentity();
        if (!identity) throw new Error('Not authenticated');

        const profile = await ctx.db.query('profiles')
            .withIndex('by_firebase_uid', q => q.eq('firebaseUID', identity.user_id as string))
            .first();
        if (!profile) throw new Error('User Profile Not Found');

        const used = await getBytesUsed(ctx, profile);
        if (wouldExceedQuota(used, storageLimit(profile), incomingSize ?? 0)) {
            throw new Error('Storage limit reached. Free up space or upgrade your plan.');
        }
    },
})

export const deleteMediaDoc = internalMutation({
    args: {
        mediaId: v.id("media"),
    }, handler: async (ctx, { mediaId }) => {
        const media = await ctx.db.get(mediaId);
        if (!media) return;

        const album = await ctx.db.get(media.albumId);

        // ADR-0004: decrement global storage usage on hard delete (what the commit added).
        await adjustStorageUsed(ctx, media.createdBy, -mediaStorageBytes(media));

        // Clear comments, reactions and reports referencing this media.
        await deleteMediaSocialRows(ctx, mediaId);

        await ctx.db.delete(mediaId);
        await releaseAlbumCover(ctx, album, media);
    }
});

export const updateMediaStatus = internalMutation({
    args: {
        mediaId: v.id('media'),
        status: v.union(
            v.literal('pending'),
            v.literal('ready'),
            v.literal('error'),
        ),
    },
    handler: async (ctx, { mediaId, status }) => {
        await ctx.db.patch(mediaId, { status });

        if (status !== 'ready') return;
        const media = await ctx.db.get(mediaId);
        if (!media) return;
        const album = await ctx.db.get(media.albumId);
        if (!album) return;
        if (album.isDynamicThumbnail || !album.cover) {
            await ctx.db.patch(media.albumId, {
                cover: coverFromMedia(media),
                thumbnail: mediaId,
                updatedAt: Date.now(),
            });
            await syncPublicCover(ctx, media.albumId, album.cover);
        }
    },
})

export const updateMediaVideoStatus = internalMutation({
    args: {
        videoUid: v.string(),
        status: v.union(
            v.literal('pending'),
            v.literal('ready'),
            v.literal('error'),
        ),
    }, handler: async (ctx, { videoUid, status }) => {
        const media = await ctx.db.query('media').withIndex('by_videoUid', q => q.eq('identifier.videoUid', videoUid)).first();
        // Unknown uid: the webhook is account-wide, so it also delivers videos that
        // belong to the other deployment. Not an error.
        if (!media) return;
        // Webhook and poller can both report the same transition; apply it once.
        if (media.status === status) return;

        await ctx.db.patch(media._id, { status });

        if (status !== 'ready') return;
        const album = await ctx.db.get(media.albumId);
        if (!album) return;
        // A dynamic cover tracks the newest ready media. A video that finishes
        // processing after newer uploads (or a stuck one repaired much later)
        // must not replace a newer cover.
        const shouldSetCover = !album.cover ||
            (album.isDynamicThumbnail && (await getLatestReadyMedia(ctx, album._id))?._id === media._id);
        if (shouldSetCover) {
            await ctx.db.patch(media.albumId, {
                cover: coverFromMedia({ ...media, status: 'ready' }),
                thumbnail: media._id,
                updatedAt: Date.now(),
            });
            await syncPublicCover(ctx, media.albumId, album.cover);
        }
    },
})

/** Pending videos committed before `createdBefore`, oldest first. */
export const listPendingVideos = internalQuery({
    args: { createdBefore: v.number(), limit: v.number() },
    handler: async (ctx, { createdBefore, limit }) => {
        const rows = await ctx.db.query('media')
            .withIndex('by_status', q => q.eq('status', 'pending').lt('_creationTime', createdBefore))
            .take(limit);
        return rows.flatMap(m => m.identifier.type === 'video' ? [m.identifier.videoUid] : []);
    },
})

/**
 * After `media` leaves `album` (deleted, or moved to another album), stop the
 * album's cover pointing at it: keep a custom cover's bytes, repoint a dynamic
 * cover at the latest other ready item, or clear a pinned one.
 */
async function releaseAlbumCover(ctx: MutationCtx, album: Doc<'albums'> | null, media: Doc<'media'>) {
    const mediaId = media._id;
    if (!album?.cover) return;

    const cover = album.cover;
    const coverRefsMedia =
        cover.mediaId === mediaId ||
        (cover.type === 'image' && media.identifier.type === 'image' && cover.imageId === media.identifier.imageId) ||
        (cover.type === 'video' && media.identifier.type === 'video' && cover.videoUid === media.identifier.videoUid);

    if (!coverRefsMedia) return;

    if (isCustomCoverObject(cover)) {
        // Keep cover.jpg display; only drop the gallery link.
        // Leave legacy `thumbnail` as-is for older clients.
        await ctx.db.patch(album._id, {
            cover: {
                type: 'image' as const,
                imageId: cover.imageId,
                width: cover.width,
                height: cover.height,
                size: cover.size,
            },
            updatedAt: Date.now(),
        });
        return;
    }

    if (album.isDynamicThumbnail) {
        await patchCoverFromLatestReady(ctx, album._id, mediaId);
        await syncPublicCover(ctx, album._id, cover);
        return;
    }

    // Pinned gallery media left the album — clear the broken pointer.
    await ctx.db.patch(album._id, {
        cover: undefined,
        thumbnail: undefined,
        updatedAt: Date.now(),
    });
    // Removes the public copy too.
    await syncPublicCover(ctx, album._id, cover);
}

/**
 * Checks for moving media to another album; shared by the plan (before any R2
 * copy) and the commit (which re-checks, since the action isn't one transaction).
 * Uploader only, into an active album they're a member of. The source may be
 * trashed: moving out is one way to keep media before a purge (ADR-0005).
 */
async function assertCanMoveMedia(ctx: QueryCtx, mediaId: Id<'media'>, targetAlbumId: Id<'albums'>) {
    const access = await requireMediaSocialAccess(ctx, mediaId, { allowTrashed: true });
    if (!canMoveMedia(access)) throw new ConvexError("You can only move your own uploads");
    if (access.media.albumId === targetAlbumId) throw new ConvexError("It's already in that album");

    const target = await ctx.db.get(targetAlbumId);
    if (!target || !albumIsLive(target)) throw new ConvexError("Album not found");
    if (!albumAllowsUploads(target)) throw new ConvexError("That album is archived");
    const role = await deriveEffectiveRole(ctx, targetAlbumId, access.profile._id);
    if (role === 'not-a-member') throw new ConvexError("You are not a member of that album");

    return { media: access.media, target };
}

export const planMediaMove = internalQuery({
    args: { mediaId: v.id('media'), targetAlbumId: v.id('albums') },
    handler: async (ctx, { mediaId, targetAlbumId }) => {
        const { media } = await assertCanMoveMedia(ctx, mediaId, targetAlbumId);
        return {
            sourceAlbumId: media.albumId,
            sourceKeys: galleryObjectKeysForMedia(media),
            targetKeys: galleryObjectKeysForMedia({ ...media, albumId: targetAlbumId }),
        };
    },
})

export const commitMediaMove = internalMutation({
    args: { mediaId: v.id('media'), sourceAlbumId: v.id('albums'), targetAlbumId: v.id('albums') },
    handler: async (ctx, { mediaId, sourceAlbumId, targetAlbumId }) => {
        const { media, target } = await assertCanMoveMedia(ctx, mediaId, targetAlbumId);
        // Moved or deleted elsewhere since the plan; the copies made for it are orphaned.
        if (media.albumId !== sourceAlbumId) throw new ConvexError("It was changed by someone else. Try again.");

        const now = Date.now();
        await ctx.db.patch(mediaId, { albumId: targetAlbumId });
        // Open reports belong to the album the media was flagged in.
        const reports = await ctx.db.query('mediaReports')
            .withIndex('by_mediaId', q => q.eq('mediaId', mediaId))
            .collect();
        for (const r of reports) await ctx.db.patch(r._id, { albumId: targetAlbumId });

        const source = await ctx.db.get(sourceAlbumId);
        await releaseAlbumCover(ctx, source, media);
        if (source) await ctx.db.patch(sourceAlbumId, { updatedAt: now });

        if (target.isDynamicThumbnail || !target.cover) {
            const previous = target.cover;
            await patchCoverFromLatestReady(ctx, targetAlbumId);
            await syncPublicCover(ctx, targetAlbumId, previous);
        } else {
            await ctx.db.patch(targetAlbumId, { updatedAt: now });
        }
    },
})

/**
 * Move your own upload to another album you belong to. Comments and reactions
 * travel with it. Images are copied to the target album's R2 prefix, the doc is
 * repointed, then the old objects are removed; videos (Stream, keyed by uid)
 * only need the doc change. Storage usage is unchanged.
 */
export const moveMedia = action({
    args: { mediaId: v.id('media'), targetAlbumId: v.id('albums') },
    handler: async (ctx, { mediaId, targetAlbumId }) => {
        const plan = await ctx.runQuery(internal.media.planMediaMove, { mediaId, targetAlbumId });

        for (let i = 0; i < plan.sourceKeys.length; i++) {
            await ctx.runAction(internal.r2.copyObject, {
                sourceKey: plan.sourceKeys[i],
                destKey: plan.targetKeys[i],
            });
        }

        try {
            await ctx.runMutation(internal.media.commitMediaMove, {
                mediaId,
                sourceAlbumId: plan.sourceAlbumId,
                targetAlbumId,
            });
        } catch (error) {
            for (const objectKey of plan.targetKeys) {
                await ctx.runAction(internal.r2.deleteObject, { objectKey });
            }
            throw error;
        }

        for (const objectKey of plan.sourceKeys) {
            await ctx.runAction(internal.r2.deleteObject, { objectKey });
        }
    },
})

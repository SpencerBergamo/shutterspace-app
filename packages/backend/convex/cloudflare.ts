/// <reference types="node" />
"use node";

import axios from "axios";
import { ConvexError, v } from "convex/values";
import crypto from "crypto";
import { api, internal } from "./_generated/api";
import { action, internalAction } from "./_generated/server";
import { MEDIA_DELIVERY_URL_TTL_SECONDS } from "./lib/mediaDelivery";
import {
    assertValidSize,
    MAX_BASIC_VIDEO_BYTES,
    STREAM_MAX_DURATION_SECONDS,
} from "./lib/uploadPolicy";
import {
    nextVideoStatusPollDelay,
    resolveStreamVideoStatus,
    streamErrorCode,
    VIDEO_RECONCILE_BATCH,
    VIDEO_RECONCILE_MIN_AGE_MS,
    type StreamVideoLookup,
} from "./lib/streamStatus";
import type { ActionCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";

const API_TOKEN = process.env.CLOUDFLARE_API_TOKEN;
const UPLOAD_BASE_URL = `https://api.cloudflare.com/client/v4/accounts/${process.env.CLOUDFLARE_ACCOUNT_ID}`;
const DELIVERY_BASE_URL = `https://customer-${process.env.CLOUDFLARE_CUSTOMER_CODE}.cloudflarestream.com`;

/**
 * - `thumbnail`: grid-sized still (height-limited)
 * - `poster`: full-resolution still (viewer / album cover)
 * - `playback`: HLS manifest
 */
export type StreamDeliveryKind = "thumbnail" | "poster" | "playback";

/** Grid tile thumbnail height. Docs: https://developers.cloudflare.com/stream/viewing-videos/displaying-thumbnails/ */
export const STREAM_GRID_THUMBNAIL_HEIGHT = 360;

const STREAM_DELIVERY_PATHS: Record<StreamDeliveryKind, string> = {
    thumbnail: `thumbnails/thumbnail.jpg?height=${STREAM_GRID_THUMBNAIL_HEIGHT}`,
    poster: "thumbnails/thumbnail.jpg",
    playback: "manifest/video.m3u8",
};

/** Mint a signed Stream delivery URL. Pure CPU; safe to call in a batch. */
export async function signStreamDeliveryUrl(
    videoUID: string,
    kind: StreamDeliveryKind,
): Promise<{ url: string; expiresAt: number }> {
    const token = await constructSig(videoUID);
    const expiresAt = Date.now() + MEDIA_DELIVERY_URL_TTL_SECONDS * 1000;
    const path = STREAM_DELIVERY_PATHS[kind];

    return {
        url: `${DELIVERY_BASE_URL}/${token}/${path}`,
        expiresAt,
    };
}

/** Single-request video upload, up to 200 MB. Used by app builds before 1.1.3. */
export const prepareVideoUpload = action({
    args: {
        albumId: v.id('albums'),
        filename: v.string(),
        /** Byte size, checked against the per-file cap. */
        incomingSize: v.number(),
    },
    handler: async (ctx, { albumId, filename, incomingSize }): Promise<{ uploadURL: string, uid: string }> => {
        assertValidSize(incomingSize, MAX_BASIC_VIDEO_BYTES);

        const membership = await ctx.runQuery(api.albumMembers.getMembership, { albumId });
        if (!membership || membership === 'not-a-member') throw new ConvexError("Not a member of this album");

        await ctx.runQuery(internal.albums.assertAlbumAcceptsUploads, { albumId });

        const url = `${UPLOAD_BASE_URL}/stream/direct_upload`;
        const response = await axios.post(url, {
            maxDurationSeconds: STREAM_MAX_DURATION_SECONDS,
            requireSignedURLs: true,
            meta: { name: filename },
        }, {
            headers: {
                Authorization: `Bearer ${API_TOKEN}`,
            }
        })

        if (!response.data || response.status !== 200) {
            console.warn("Cloudflare video upload error: ", response.data);
            throw new ConvexError("Invalid response");
        };

        const { uploadURL, uid }: { uploadURL: string, uid: string } = response.data.result;
        return { uploadURL, uid };
    },
})

/**
 * The caller must be a member of `albumId` AND the video must belong to that album.
 * Membership alone isn't enough: otherwise a member of any album could sign any
 * Stream uid they learned.
 */
async function assertCanViewVideo(ctx: ActionCtx, albumId: Id<'albums'>, videoUID: string) {
    const membership = await ctx.runQuery(api.albumMembers.getMembership, { albumId });
    if (!membership || membership === 'not-a-member') throw new ConvexError('Unauthorized');

    const owner = await ctx.runQuery(internal.media.getVideoOwner, { videoUid: videoUID });
    if (!owner || owner.albumId !== albumId) throw new ConvexError('Unauthorized');
}

export const getVideoThumbnailURL = action({
    args: {
        albumId: v.id('albums'),
        videoUID: v.string(),
    },
    returns: v.string(),
    handler: async (ctx, { albumId, videoUID }): Promise<string> => {
        await assertCanViewVideo(ctx, albumId, videoUID);

        const { url } = await signStreamDeliveryUrl(videoUID, "poster");
        return url;
    }
});

export const getVideoPlaybackURL = action({
    args: {
        albumId: v.id('albums'),
        videoUID: v.string(),
    },
    returns: v.string(),
    handler: async (ctx, { albumId, videoUID }): Promise<string> => {
        await assertCanViewVideo(ctx, albumId, videoUID);

        const { url } = await signStreamDeliveryUrl(videoUID, "playback");
        return url;
    }
});

/**
 * Same as `getVideoPlaybackURL`, but also returns the signature expiry so the
 * client can cache accurately. `getVideoPlaybackURL` stays as-is for older app
 * builds that expect a plain string.
 */
export const getVideoPlayback = action({
    args: {
        albumId: v.id('albums'),
        videoUID: v.string(),
    },
    returns: v.object({ url: v.string(), expiresAt: v.number() }),
    handler: async (ctx, { albumId, videoUID }): Promise<{ url: string; expiresAt: number }> => {
        await assertCanViewVideo(ctx, albumId, videoUID);

        return await signStreamDeliveryUrl(videoUID, "playback");
    }
});

export const getPublicThumbnail = internalAction({
    args: { videoUID: v.string() },
    returns: v.string(),
    handler: async (_ctx, { videoUID }): Promise<string> => {
        const { url } = await signStreamDeliveryUrl(videoUID, "poster");
        return url;
    }
})

export const deleteVideo = internalAction({
    args: { videoUID: v.string() },
    handler: async (_ctx, { videoUID }) => {
        const url = `https://api.cloudflare.com/client/v4/accounts/${process.env.CLOUDFLARE_ACCOUNT_ID}/stream/${videoUID}`;
        await axios.delete(url, {
            headers: {
                Authorization: `Bearer ${API_TOKEN}`,
            },
            // Already gone counts as deleted, so purges can be retried.
            validateStatus: (status) => (status >= 200 && status < 300) || status === 404,
        }).catch(e => {
            console.error('Failed to delete video from Cloudflare Stream', e);
            throw new ConvexError('Failed to delete video');
        });
    }
})

/** Has Stream fetch a video from a URL; returns its uid. */
export async function copyVideoToStream(sourceUrl: string, name: string): Promise<string> {
    const response = await axios.post(`${UPLOAD_BASE_URL}/stream/copy`, {
        url: sourceUrl,
        requireSignedURLs: true,
        maxDurationSeconds: STREAM_MAX_DURATION_SECONDS,
        meta: { name },
    }, { headers: { Authorization: `Bearer ${API_TOKEN}` }, timeout: 60_000 });
    const uid = response.data?.result?.uid;
    if (typeof uid !== "string") throw new Error("Invalid response from Stream");
    return uid;
}

export async function lookupStreamVideo(videoUID: string): Promise<StreamVideoLookup> {
    const url = `${UPLOAD_BASE_URL}/stream/${videoUID}`;
    const response = await axios.get(url, {
        headers: { Authorization: `Bearer ${API_TOKEN}` },
        // A 404 is an answer (the video is gone), not a failure.
        validateStatus: (status) => status === 200 || status === 404,
    });
    if (response.status === 404) return { found: false };
    const result = response.data?.result ?? {};
    return {
        found: true,
        readyToStream: result.readyToStream,
        state: result.status?.state,
        errorCode: result.status?.errorReasonCode,
        durationSeconds: result.duration,
    };
}

/**
 * Polls Stream after a video is committed until it is ready or failed, so the
 * status doesn't depend on the account-wide webhook reaching this deployment.
 */
export const syncVideoStatus = internalAction({
    args: { videoUid: v.string(), attempt: v.number() },
    handler: async (ctx, { videoUid, attempt }) => {
        let status: "ready" | "error" | null = null;
        let errorCode: string | undefined;
        try {
            const lookup = await lookupStreamVideo(videoUid);
            status = resolveStreamVideoStatus(lookup);
            if (status === "error") errorCode = streamErrorCode(lookup);
        } catch (e) {
            console.warn("Stream status lookup failed; will retry", videoUid, e);
        }
        if (status) {
            await ctx.runMutation(internal.media.updateMediaVideoStatus, { videoUid, status, errorCode });
            return;
        }
        const delay = nextVideoStatusPollDelay(attempt + 1);
        if (delay !== null) {
            await ctx.scheduler.runAfter(delay, internal.cloudflare.syncVideoStatus, {
                videoUid,
                attempt: attempt + 1,
            });
        }
    },
})

/** Settles videos still `pending` after their poll window (hourly cron, or run by hand). */
export const reconcilePendingVideos = internalAction({
    args: {
        dryRun: v.optional(v.boolean()),
        limit: v.optional(v.number()),
    },
    handler: async (ctx, { dryRun, limit }) => {
        const videoUids: string[] = await ctx.runQuery(internal.media.listPendingVideos, {
            createdBefore: Date.now() - VIDEO_RECONCILE_MIN_AGE_MS,
            limit: limit ?? VIDEO_RECONCILE_BATCH,
        });
        const summary = { checked: 0, ready: 0, error: 0, stillProcessing: 0, failedLookups: 0 };
        for (const videoUid of videoUids) {
            summary.checked++;
            let status: "ready" | "error" | null;
            let errorCode: string | undefined;
            try {
                const lookup = await lookupStreamVideo(videoUid);
                status = resolveStreamVideoStatus(lookup);
                if (status === "error") errorCode = streamErrorCode(lookup);
            } catch (e) {
                summary.failedLookups++;
                console.warn("Stream status lookup failed", videoUid, e);
                continue;
            }
            if (!status) {
                summary.stillProcessing++;
                continue;
            }
            summary[status]++;
            if (!dryRun) {
                await ctx.runMutation(internal.media.updateMediaVideoStatus, { videoUid, status, errorCode });
            }
        }
        // console.log("reconcilePendingVideos", { dryRun: !!dryRun, ...summary });
        return summary;
    },
})

async function constructSig(videoUID: string) {
    const base64PEM = process.env.CLOUDFLARE_STREAM_PEM;
    const keyID = process.env.CLOUDFLARE_STREAM_KEY_ID;

    if (!base64PEM || !keyID) throw new ConvexError('Missing PEM or Key ID');

    const pem = Buffer.from(base64PEM, 'base64').toString('utf8');
    const expiresIn = Math.floor(Date.now() / 1000) + MEDIA_DELIVERY_URL_TTL_SECONDS;

    const header = {
        alg: 'RS256',
        kid: keyID,
    };

    const payload = {
        sub: videoUID,
        kid: keyID,
        exp: expiresIn,
    };

    const b64url = (buf: Buffer): string => {
        return buf
            .toString('base64')
            .replace(/=/g, "")
            .replace(/\+/g, "-")
            .replace(/\//g, "_");
    }

    const encodedHeader = b64url(Buffer.from(JSON.stringify(header)));
    const encodedPayload = b64url(Buffer.from(JSON.stringify(payload)));
    const signingInput = `${encodedHeader}.${encodedPayload}`;

    const signer = crypto.createSign('RSA-SHA256');
    signer.update(signingInput);
    const signatureBuffer = signer.sign(pem);
    const signature = b64url(signatureBuffer);

    return `${signingInput}.${signature}`;
}

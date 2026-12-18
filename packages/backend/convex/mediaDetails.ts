import { ConvexError, v } from "convex/values";
import { MAX_CAPTION_LENGTH } from "../types/Media";
import { mutation, query } from "./_generated/server";
import { albumAllowsEdits, albumIsLive } from "./lib/albumLifecycle";
import { parseExifToEpoch } from "./lib/dates";
import {
    canDeleteMedia,
    canEditCaption,
    canMoveMedia,
    canReportMedia,
    getMediaSocialAccess,
    requireMediaSocialAccess,
    summarizeReactions,
} from "./lib/mediaSocial";

/**
 * Everything the media viewer's overlay shows for one item: uploader, caption or
 * date, reaction and comment counts, and which actions the caller may take.
 * Null when the caller can't see the media (not a member, media gone). In a trashed
 * album it stays readable but `interact` is false: no new comments or reactions (ADR-0005).
 */
export const getMediaDetails = query({
    args: { mediaId: v.id("media") },
    handler: async (ctx, { mediaId }) => {
        const access = await getMediaSocialAccess(ctx, mediaId);
        if (!access) return null;
        const { media, profile } = access;
        const interact = albumIsLive(access.album);

        const [uploader, reactions, comments, report] = await Promise.all([
            ctx.db.get(media.createdBy),
            ctx.db.query("reactions").withIndex("by_mediaId", q => q.eq("mediaId", mediaId)).collect(),
            ctx.db.query("comments").withIndex("by_mediaId", q => q.eq("mediaId", mediaId)).collect(),
            ctx.db.query("mediaReports")
                .withIndex("by_mediaId_reportedBy", q => q.eq("mediaId", mediaId).eq("reportedBy", profile._id))
                .first(),
        ]);

        return {
            mediaId,
            caption: media.caption,
            // When the photo or video was taken; upload time when the file had no date.
            takenAt: parseExifToEpoch(media.dateTaken) ?? media._creationTime,
            uploader: uploader && uploader.isDeleted !== true
                ? {
                    _id: uploader._id,
                    nickname: uploader.nickname,
                    avatarKey: uploader.avatarKey,
                    ssoAvatarUrl: uploader.ssoAvatarUrl,
                }
                : null,
            reactions: summarizeReactions(reactions, profile._id),
            commentCount: comments.length,
            reportedByMe: report !== null,
            permissions: {
                delete: canDeleteMedia(access),
                editCaption: canEditCaption(access),
                move: canMoveMedia(access),
                report: interact && canReportMedia(access),
                /** Comment and react; false while the album awaits deletion. */
                interact,
            },
        };
    },
})

/**
 * Set or clear (empty string) a media item's caption. Uploader or Host only.
 * Captions are edits, so archived albums are read-only for them too.
 */
export const setCaption = mutation({
    args: { mediaId: v.id("media"), caption: v.string() },
    handler: async (ctx, { mediaId, caption }) => {
        const access = await requireMediaSocialAccess(ctx, mediaId);
        if (!canEditCaption(access)) throw new ConvexError("Only the uploader or the album's host can edit the caption");
        if (!albumAllowsEdits(access.album)) throw new ConvexError("This album is archived");

        const trimmed = caption.trim();
        if (trimmed.length > MAX_CAPTION_LENGTH) throw new ConvexError("Caption is too long");
        await ctx.db.patch(mediaId, { caption: trimmed.length > 0 ? trimmed : undefined });
    },
})

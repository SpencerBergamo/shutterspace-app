import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

/**
 * Transitional schema (backwards-compatible with production).
 *
 * Legacy fields stay optional so older app versions keep working while newer
 * clients use the ADR fields. Run phase-1 `backfill*` migrations after deploy,
 * then phase-2 `drop*` migrations once all users are on the new app, then
 * remove the legacy fields from this file in a follow-up PR.
 */
export default defineSchema({
    profiles: defineTable({
        firebaseUID: v.string(),
        joined: v.number(),
        authProvider: v.union(
            v.literal("email"),
            v.literal("google"),
            v.literal("apple"),
        ),
        email: v.string(),
        nickname: v.string(),
        avatarKey: v.optional(v.string()), // R2 key for public avatars: 'avatars/{profile._id}.jpg'
        ssoAvatarUrl: v.optional(v.string()), // URL for SSO avatars
        shareCode: v.optional(v.string()),
        shareCodeUpdatedAt: v.optional(v.number()),
        // ADR-0004 (new). `storageUsedBytes` is legacy: usage now lives in
        // `storageUsage` so uploads don't rewrite the profile. Read only as a
        // fallback until `backfillStorageUsage` has run; no longer written.
        storageUsedBytes: v.optional(v.number()),
        // Unused: the storage limit was removed. Kept because existing rows have it.
        storageLimitBytes: v.optional(v.number()),
        // ADR-0004 legacy — drop via dropLegacyProfileStorageQuota
        storageQuota: v.optional(v.number()),
        isDeleted: v.optional(v.boolean()),
        // ADR-0006: set while the account waits out its 30-day deletion grace
        // period; signing back in clears both (account.cancelAccountDeletion).
        deletionScheduledAt: v.optional(v.number()),
        scheduledDeletionId: v.optional(v.id('_scheduled_functions')),
    }).index('by_firebase_uid', ['firebaseUID'])
        .index('by_shareCode', ['shareCode']),

    friendships: defineTable({
        members: v.optional(v.array(v.id('profiles'))),
        senderId: v.id('profiles'),
        recipientId: v.id('profiles'),
        status: v.union(
            v.literal('pending'),
            v.literal('accepted'),
            v.literal('blocked'),
            v.literal('rejected'),
        ),
        createdAt: v.optional(v.number()),
        updatedAt: v.number(),
    }).index('by_senderId', ['senderId'])
        .index('by_recipientId', ['recipientId']),

    // ADR-0002: explicit lifecycle status, epoch-ms event times + IANA timezone,
    // and a scalar `startsAt` for date-range queries.
    albums: defineTable({
        hostId: v.id("profiles"),
        title: v.string(),
        description: v.optional(v.string()),
        // Legacy pin — Phase 1: backfillAlbumCovers; Phase 2: dropAlbumThumbnails
        thumbnail: v.optional(v.id('media')),
        // Denormalized display cover (list / header / invite).
        cover: v.optional(v.union(
            v.object({
                type: v.literal('image'),
                imageId: v.string(),
                width: v.number(),
                height: v.number(),
                size: v.optional(v.number()),
                mediaId: v.optional(v.id('media')),
            }),
            v.object({
                type: v.literal('video'),
                videoUid: v.string(),
                duration: v.number(),
                width: v.optional(v.number()),
                height: v.optional(v.number()),
                mediaId: v.optional(v.id('media')),
            }),
        )),
        // Issue #13: key of the cover's copy in the public `covers` bucket
        // (`covers/{albumId}/{uuid}.{ext}`). Unset while a copy is in flight and on
        // albums not yet backfilled; clients then fall back to getAlbumCoverUrl.
        publicCoverKey: v.optional(v.string()),
        // Bumped on every cover change; a copy job only stores its key if the
        // revision it was scheduled for is still current (race guard).
        publicCoverRevision: v.optional(v.number()),
        isDynamicThumbnail: v.boolean(),
        openInvites: v.boolean(),
        // Transitional: legacy ISO-string range OR new epoch+timezone range.
        // Phase 1 leaves strings in place (old clients); Phase 2 normalizes.
        dateRange: v.optional(v.union(
            v.object({
                start: v.string(),
                end: v.optional(v.string()),
            }),
            v.object({
                start: v.number(),
                end: v.optional(v.number()),
                timezone: v.string(),
            }),
        )),
        startsAt: v.optional(v.number()),
        location: v.optional(v.object({
            lat: v.number(),
            lng: v.number(),
            name: v.optional(v.string()),
            address: v.optional(v.string()),
        })),
        // ADR-0002 new — optional until backfillAlbumLifecycleAndTimes
        status: v.optional(v.union(
            v.literal('active'),
            v.literal('archived'),
            v.literal('trashed'),
        )),
        // ADR-0002 legacy — drop via dropLegacyAlbumLifecycleFields
        isDeleted: v.optional(v.boolean()),
        updatedAt: v.number(),
        expiresAt: v.optional(v.number()),
        scheduledArchiveId: v.optional(v.id('_scheduled_functions')),
        deletionScheduledAt: v.optional(v.number()),
        scheduledDeletionId: v.optional(v.id('_scheduled_functions')),
        // ADR-0006: trashed because its Host requested account deletion, so
        // cancelling the account deletion restores it (and nothing else).
        trashedForAccountDeletion: v.optional(v.boolean()),
    }).index('by_hostId', ['hostId'])
        .index('by_updatedAt', ['updatedAt'])
        .index('by_startsAt', ['startsAt'])
        .index('by_status', ['status'])
        .searchIndex('by_title', {
            searchField: "title"
        }),

    // ADR-0001: roles are `member`/`moderator` only going forward. Host is
    // albums.hostId. Legacy `host`/`pending` roles remain allowed until
    // dropLegacyHostAlbumMemberRows.
    albumMembers: defineTable({
        albumId: v.id("albums"),
        profileId: v.id("profiles"),
        role: v.union(
            v.literal('member'),
            v.literal('moderator'),
            // Legacy (production) — remove after dropLegacyHostAlbumMemberRows
            v.literal('host'),
            v.literal('pending'),
        ),
        // ADR-0001 new — optional until backfillAlbumMemberStatus
        status: v.optional(v.union(
            v.literal('pending'),
            v.literal('active'),
        )),
        joinedAt: v.number(),
        updatedAt: v.optional(v.number()),
    }).index("by_albumId", ["albumId"])
        .index("by_profileId", ["profileId"])
        .index("by_album_profileId", ["albumId", "profileId"])
        .index("by_album_status", ["albumId", "status"]),

    inviteCodes: defineTable({
        code: v.string(), // 6-character alphanumeric code
        albumId: v.id('albums'),
        createdBy: v.id('profiles'),
        role: v.union(
            v.literal('member'),
            v.literal('moderator'),
        ),
        openInvites: v.optional(v.boolean()),
    }).index('by_code', ['code'])
        .index('by_albumId', ['albumId'])
        .index('by_createdBy', ['createdBy']),

    media: defineTable({
        albumId: v.id("albums"),
        createdBy: v.id('profiles'),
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
        size: v.optional(v.number()),
        // Thumbnail for images (1200px JPEG, ~400px on older uploads; in R2 next to the original, see
        // `thumbnailObjectId`). Absent on videos and on images uploaded before
        // thumbnails existed; delivery then falls back to the original.
        thumbId: v.optional(v.string()),
        thumbSize: v.optional(v.number()),
        // Long-edge limit the thumbnail was made at (1200). Absent on ~400px ones from
        // older app builds; the viewer then loads the original.
        thumbMaxEdge: v.optional(v.number()),
        // Transitional: legacy EXIF/ISO string OR epoch ms.
        dateTaken: v.optional(v.union(v.string(), v.number())),
        location: v.optional(v.object({
            lat: v.number(),
            lng: v.number(),
            name: v.optional(v.string()),
            address: v.optional(v.string()),
        })),
        // Soft-delete flag. New rows always write `false`; it is also the
        // pagination key of `by_album_deleted` (see paginateMedia). Legacy rows
        // may be `undefined` until `backfillAlbumLifecycleAndTimes` normalizes them.
        isDeleted: v.optional(v.boolean()),
        status: v.union(
            v.literal('pending'),
            v.literal('ready'),
            v.literal('error'),
        ),
        // Why a video failed (`streamErrorCode`); only with status `error`.
        errorCode: v.optional(v.string()),
        // Shown in the viewer in place of the date. Set by the uploader or the
        // album's Host (`mediaDetails.setCaption`); unlike filename/dateTaken/location
        // it stays editable.
        caption: v.optional(v.string()),
    }).index("by_albumId", ["albumId"])
        .index("by_profileId", ["createdBy"])
        .index("by_videoUid", ["identifier.videoUid"])
        .index("by_status", ["status"])
        .index("by_imageId", ["identifier.imageId"])
        // Idempotency key for client upload retries (see media.createMedia).
        .index("by_assetId", ["assetId"])
        // Gallery pagination over non-deleted rows (`_creationTime` is implicit).
        .index("by_album_deleted", ["albumId", "isDeleted"])
        // One member's uploads in one album ("Delete My Data", leave & delete).
        .index("by_album_createdBy", ["albumId", "createdBy"])
        // Gallery "Date Captured" view (paginateMedia, view: 'captured'). Rows without a
        // dateTaken sort first ascending, so they land at the end of the newest-first list.
        .index("by_album_deleted_taken", ["albumId", "isDeleted", "dateTaken"])
        // Gallery "Uploaded by Me" view (paginateMedia, view: 'mine').
        .index("by_album_createdBy_deleted", ["albumId", "createdBy", "isDeleted"]),

    // Videos on their way to R2 in parts (videoUploads.ts). Short-lived: removed once
    // Stream has its copy, or after 6 days unfinished.
    videoUploads: defineTable({
        albumId: v.id("albums"),
        createdBy: v.id("profiles"),
        assetId: v.string(),
        filename: v.string(),
        size: v.number(),
        // Milliseconds, like `media.identifier.duration`.
        duration: v.number(),
        width: v.optional(v.number()),
        height: v.optional(v.number()),
        dateTaken: v.optional(v.string()),
        partBytes: v.number(),
        key: v.string(),
        r2UploadId: v.string(),
        status: v.union(v.literal("uploading"), v.literal("finishing"), v.literal("done")),
        // When the current finishing attempt started (`FINISH_LEASE_MS`).
        claimedAt: v.optional(v.number()),
        streamUid: v.optional(v.string()),
    }).index("by_uploader_asset", ["createdBy", "albumId", "assetId"]),

    // ADR-0004: per-profile storage counter, kept off `profiles` so uploads
    // don't re-run every query that reads the uploader's profile. Only
    // lib/storage.ts (adjustStorageUsed, getBytesUsed) reads or writes it.
    storageUsage: defineTable({
        profileId: v.id("profiles"),
        bytesUsed: v.number(),
    }).index("by_profileId", ["profileId"]),

    comments: defineTable({
        mediaId: v.id("media"),
        createdBy: v.id("profiles"),
        text: v.string(),
        createdAt: v.number(),
        parentCommentId: v.optional(v.id('comments')),
    }).index("by_mediaId", ["mediaId"])
        .index("by_profileId", ["createdBy"])
        .index("by_parentCommentId", ["parentCommentId"])
        .index('by_mediaId_createdAt', ['mediaId', 'createdAt']),

    // One emoji reaction per profile per media: any single standard emoji (isReactionEmoji in types/Reaction.ts).
    // A like is a ❤️ reaction. Reactions aren't moderatable: only the reactor can change or remove one.
    reactions: defineTable({
        mediaId: v.id("media"),
        profileId: v.id("profiles"),
        emoji: v.string(),
        createdAt: v.number(),
    }).index("by_mediaId", ["mediaId"])
        .index("by_profileId", ["profileId"])
        .index("by_mediaId_profileId", ["mediaId", "profileId"]),

    // "Flag Inappropriate" from the media viewer. One open report per profile per media.
    mediaReports: defineTable({
        mediaId: v.id("media"),
        albumId: v.id("albums"),
        reportedBy: v.id("profiles"),
        createdAt: v.number(),
    }).index("by_mediaId", ["mediaId"])
        .index("by_albumId", ["albumId"])
        .index("by_mediaId_reportedBy", ["mediaId", "reportedBy"])
        .index("by_reportedBy", ["reportedBy"]),

    // Uploads that failed on the device. Those that never reach R2 or Stream leave no
    // trace anywhere else. Capped per profile (reports.reportUploadFailure).
    uploadFailures: defineTable({
        profileId: v.id("profiles"),
        albumId: v.optional(v.id("albums")),
        stage: v.string(),
        error: v.string(),
        /** True when the app gave up; false when it will retry on its own. */
        final: v.boolean(),
        attempts: v.number(),
        mediaType: v.optional(v.string()),
        extension: v.optional(v.string()),
        size: v.optional(v.number()),
        platform: v.string(),
        osVersion: v.string(),
        appVersion: v.optional(v.string()),
        createdAt: v.number(),
    }).index("by_profileId", ["profileId"]),

    // In-app inbox (types/Notification.ts). One row per recipient; grouped kinds
    // (reactions, photos added, joins) fold into the recipient's latest unread row
    // with the same `groupKey` instead of adding another (lib/notifications.ts).
    notifications: defineTable({
        recipientId: v.id("profiles"),
        kind: v.union(
            v.literal("comment"),
            v.literal("reply"),
            v.literal("reaction"),
            v.literal("media_added"),
            v.literal("member_joined"),
            v.literal("added_to_album"),
            v.literal("album_trashed"),
            v.literal("album_restored"),
            v.literal("album_archived"),
        ),
        albumId: v.id("albums"),
        mediaId: v.optional(v.id("media")),
        commentId: v.optional(v.id("comments")),
        groupKey: v.optional(v.string()),
        // Distinct actors, most recent first (capped); empty for system events.
        actorIds: v.array(v.id("profiles")),
        // Grouped events folded into this row (photos added, reactions, joins).
        itemCount: v.number(),
        // Comment text or reaction emoji.
        preview: v.optional(v.string()),
        updatedAt: v.number(),
    }).index("by_recipient_updatedAt", ["recipientId", "updatedAt"])
        .index("by_recipient_groupKey", ["recipientId", "groupKey"])
        .index("by_albumId", ["albumId"])
        .index("by_mediaId", ["mediaId"])
        .index("by_commentId", ["commentId"]),

    // When each profile last opened the inbox: notifications updated after it are
    // unread. Kept off `profiles` so marking the inbox seen doesn't re-run every
    // query that reads the profile.
    inboxState: defineTable({
        profileId: v.id("profiles"),
        seenAt: v.number(),
    }).index("by_profileId", ["profileId"]),
});

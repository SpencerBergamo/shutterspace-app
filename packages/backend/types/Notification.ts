import { Id } from "../convex/_generated/dataModel";
import { AlbumCover } from "./Album";
import { Media } from "./Media";

/**
 * What an inbox notification is about. In-app only for now; push can be layered
 * on the same rows later.
 *
 * - comment / reply / reaction: social activity on the recipient's photo or comment.
 * - media_added: other members added photos to an album the recipient is in (grouped).
 * - member_joined: people joined an album the recipient hosts (grouped).
 * - added_to_album: someone added the recipient to an album.
 * - album_trashed / album_restored / album_archived: album lifecycle (ADR-0002, ADR-0005).
 */
export type NotificationKind =
    | "comment"
    | "reply"
    | "reaction"
    | "media_added"
    | "member_joined"
    | "added_to_album"
    | "album_trashed"
    | "album_restored"
    | "album_archived";

export interface NotificationActor {
    _id: Id<"profiles">;
    nickname: string;
    avatarKey?: string;
    ssoAvatarUrl?: string;
}

/** One inbox row, as `notifications.listInbox` returns it. */
export interface InboxNotification {
    _id: Id<"notifications">;
    kind: NotificationKind;
    /** Last activity; the inbox's sort key and what unread state compares against. */
    updatedAt: number;
    /** Up to two most recent actors, newest first (deleted profiles left out). */
    actors: NotificationActor[];
    /** Distinct people behind a grouped row, e.g. "Sam and 3 others". */
    actorCount: number;
    /** Grouped events, e.g. photos added or reactions. */
    itemCount: number;
    /** Comment text or reaction emoji. */
    preview?: string;
    album: {
        _id: Id<"albums">;
        title: string;
        cover?: AlbumCover;
        publicCoverKey?: string;
        deletionScheduledAt?: number;
    };
    /** The photo the activity is on, while it still exists. */
    media?: Media;
}

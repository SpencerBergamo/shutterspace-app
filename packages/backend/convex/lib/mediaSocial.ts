import { ConvexError } from "convex/values";
import { MemberRole } from "../../types/Album";
import { Doc, Id } from "../_generated/dataModel";
import { MutationCtx, QueryCtx } from "../_generated/server";
import { albumIsVisible } from "./albumLifecycle";
import { deriveEffectiveRole, getCurrentProfile } from "./auth";

type Ctx = QueryCtx | MutationCtx;

export interface MediaSocialAccess {
    profile: Doc<"profiles">;
    media: Doc<"media">;
    album: Doc<"albums">;
    role: Exclude<MemberRole, "not-a-member">;
}

/**
 * Who may like or comment on a media item: any active member (or the Host) of a
 * visible album, whatever its status — archived albums stay social (ADR-0004).
 * Returns null when signed out, the media is gone, the album is trashed, or the
 * caller isn't a member; queries use that to render nothing instead of throwing.
 */
export async function getMediaSocialAccess(
    ctx: Ctx,
    mediaId: Id<"media">,
): Promise<MediaSocialAccess | null> {
    const profile = await getCurrentProfile(ctx);
    if (!profile) return null;

    const media = await ctx.db.get(mediaId);
    if (!media || media.isDeleted === true) return null;

    const album = await ctx.db.get(media.albumId);
    if (!album || !albumIsVisible(album)) return null;

    const role = await deriveEffectiveRole(ctx, media.albumId, profile._id);
    if (role === "not-a-member") return null;

    return { profile, media, album, role };
}

/** Same as `getMediaSocialAccess`, for mutations: throws a user-facing error instead. */
export async function requireMediaSocialAccess(
    ctx: Ctx,
    mediaId: Id<"media">,
): Promise<MediaSocialAccess> {
    const profile = await getCurrentProfile(ctx);
    if (!profile) throw new ConvexError("User Not Found");

    const media = await ctx.db.get(mediaId);
    if (!media || media.isDeleted === true) throw new ConvexError("Media not found");

    const album = await ctx.db.get(media.albumId);
    if (!album || !albumIsVisible(album)) throw new ConvexError("Album not found");

    const role = await deriveEffectiveRole(ctx, media.albumId, profile._id);
    if (role === "not-a-member") throw new ConvexError("You are not a member of this album");

    return { profile, media, album, role };
}

/** Author may delete their own comment; a Moderator or Host may delete any (ADR-0004). */
export function canDeleteComment(
    comment: Pick<Doc<"comments">, "createdBy">,
    access: Pick<MediaSocialAccess, "profile" | "role">,
): boolean {
    return (
        comment.createdBy === access.profile._id ||
        access.role === "host" ||
        access.role === "moderator"
    );
}

export interface CommentAuthor {
    _id: Id<"profiles">;
    nickname: string;
    avatarKey?: string;
    ssoAvatarUrl?: string;
}

export interface MediaComment {
    _id: Id<"comments">;
    text: string;
    createdAt: number;
    parentCommentId?: Id<"comments">;
    /** Null when the author's profile has been deleted. */
    author: CommentAuthor | null;
    canDelete: boolean;
}

/**
 * A media item's comments, oldest first (replies interleave by time; the client
 * groups them under their parent). Null when the caller can't see the media.
 */
export async function listMediaComments(
    ctx: QueryCtx,
    mediaId: Id<"media">,
): Promise<MediaComment[] | null> {
    const access = await getMediaSocialAccess(ctx, mediaId);
    if (!access) return null;

    const comments = await ctx.db.query("comments")
        .withIndex("by_mediaId_createdAt", q => q.eq("mediaId", mediaId))
        .order("asc")
        .collect();

    const authorIds = [...new Set(comments.map(c => c.createdBy))];
    const authors = new Map<Id<"profiles">, CommentAuthor | null>();
    await Promise.all(authorIds.map(async (id) => {
        const profile = await ctx.db.get(id);
        authors.set(id, profile && profile.isDeleted !== true
            ? {
                _id: profile._id,
                nickname: profile.nickname,
                avatarKey: profile.avatarKey,
                ssoAvatarUrl: profile.ssoAvatarUrl,
            }
            : null);
    }));

    return comments.map(c => ({
        _id: c._id,
        text: c.text,
        createdAt: c.createdAt,
        parentCommentId: c.parentCommentId,
        author: authors.get(c.createdBy) ?? null,
        canDelete: canDeleteComment(c, access),
    }));
}

/**
 * CONTEXT.md permission model: own media, or Host; a Moderator may moderate any
 * non-Host content (including other Moderators'), never the Host's.
 */
export function canDeleteMedia(access: MediaSocialAccess): boolean {
    const { profile, media, album, role } = access;
    return (
        media.createdBy === profile._id ||
        role === "host" ||
        (role === "moderator" && media.createdBy !== album.hostId)
    );
}

/** Captions are written by the uploader or the album's Host. */
export function canEditCaption(access: MediaSocialAccess): boolean {
    return access.media.createdBy === access.profile._id || access.role === "host";
}

/** Only the uploader may move their media, and only once it has finished processing. */
export function canMoveMedia(access: MediaSocialAccess): boolean {
    return access.media.createdBy === access.profile._id && access.media.status === "ready";
}

/** Flagging your own upload makes no sense; delete it instead. */
export function canReportMedia(access: MediaSocialAccess): boolean {
    return access.media.createdBy !== access.profile._id;
}

export interface ReactionSummary {
    /** Emoji with at least one reaction, most used first (ties keep first-used order). */
    counts: { emoji: string; count: number }[];
    total: number;
    /** The caller's reaction, if any. */
    mine: string | null;
}

export function summarizeReactions(
    reactions: readonly Pick<Doc<"reactions">, "emoji" | "profileId" | "createdAt">[],
    profileId: Id<"profiles">,
): ReactionSummary {
    const byEmoji = new Map<string, { count: number; first: number }>();
    let mine: string | null = null;
    for (const r of reactions) {
        const entry = byEmoji.get(r.emoji) ?? { count: 0, first: r.createdAt };
        entry.count++;
        entry.first = Math.min(entry.first, r.createdAt);
        byEmoji.set(r.emoji, entry);
        if (r.profileId === profileId) mine = r.emoji;
    }
    const counts = [...byEmoji.entries()]
        .sort(([, a], [, b]) => b.count - a.count || a.first - b.first)
        .map(([emoji, { count }]) => ({ emoji, count }));
    return { counts, total: reactions.length, mine };
}

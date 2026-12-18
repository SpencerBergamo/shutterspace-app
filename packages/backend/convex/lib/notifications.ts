import { NotificationKind } from "../../types/Notification";
import { Doc, Id } from "../_generated/dataModel";
import { MutationCtx, QueryCtx } from "../_generated/server";

type Ctx = QueryCtx | MutationCtx;

/** Rows deleted per mutation when clearing notifications. */
export const CLEAR_BATCH_SIZE = 500;

/** Distinct actors remembered on a grouped row; enough for "Sam and 19 others". */
export const MAX_TRACKED_ACTORS = 20;

/** Kinds that are about one photo and go away with it. */
const MEDIA_SCOPED_KINDS: ReadonlySet<NotificationKind> = new Set(["comment", "reply", "reaction"]);

/** `actorIds` after `actorId` acts again: moved to the front, deduped, capped. */
export function withActor(
    actorIds: readonly Id<"profiles">[],
    actorId: Id<"profiles">,
    cap: number = MAX_TRACKED_ACTORS,
): Id<"profiles">[] {
    return [actorId, ...actorIds.filter((id) => id !== actorId)].slice(0, cap);
}

/**
 * Whether a membership row grants access, matching `deriveEffectiveRole`:
 * pending (legacy role or status) doesn't; legacy rows without `status` do.
 */
export function isActiveMembership(row: Pick<Doc<"albumMembers">, "role" | "status">): boolean {
    if (row.role === "pending" || row.status === "pending") return false;
    if (row.status !== undefined && row.status !== "active") return false;
    return true;
}

/** When the profile last opened the inbox (0 if never). */
export async function getInboxSeenAt(ctx: Ctx, profileId: Id<"profiles">): Promise<number> {
    const row = await ctx.db.query("inboxState")
        .withIndex("by_profileId", q => q.eq("profileId", profileId))
        .first();
    return row?.seenAt ?? 0;
}

/** The Host plus every active member of an album. */
export async function albumRoster(ctx: Ctx, album: Doc<"albums">): Promise<Id<"profiles">[]> {
    const rows = await ctx.db.query("albumMembers")
        .withIndex("by_albumId", q => q.eq("albumId", album._id))
        .collect();
    const ids = new Set<Id<"profiles">>([album.hostId]);
    for (const row of rows) if (isActiveMembership(row)) ids.add(row.profileId);
    return [...ids];
}

export interface NotifyArgs {
    recipientId: Id<"profiles">;
    kind: NotificationKind;
    albumId: Id<"albums">;
    /** Who did it; omitted for system events (auto-archive). Never notified of their own action. */
    actorId?: Id<"profiles">;
    mediaId?: Id<"media">;
    commentId?: Id<"comments">;
    preview?: string;
    /**
     * Folds this event into the recipient's latest row with the same key while
     * that row is still unread, so a burst reads "Sam and 2 others reacted".
     */
    groupKey?: string;
}

/** Record one event in a recipient's inbox. */
export async function notify(ctx: MutationCtx, args: NotifyArgs): Promise<void> {
    const { recipientId, actorId, groupKey } = args;
    if (actorId !== undefined && actorId === recipientId) return;
    const now = Date.now();

    if (groupKey !== undefined) {
        const latest = await ctx.db.query("notifications")
            .withIndex("by_recipient_groupKey", q => q.eq("recipientId", recipientId).eq("groupKey", groupKey))
            .order("desc")
            .first();
        if (latest && latest.updatedAt > (await getInboxSeenAt(ctx, recipientId))) {
            await ctx.db.patch(latest._id, {
                actorIds: actorId !== undefined ? withActor(latest.actorIds, actorId) : latest.actorIds,
                itemCount: latest.itemCount + 1,
                preview: args.preview ?? latest.preview,
                mediaId: args.mediaId ?? latest.mediaId,
                updatedAt: now,
            });
            return;
        }
    }

    await ctx.db.insert("notifications", {
        recipientId,
        kind: args.kind,
        albumId: args.albumId,
        mediaId: args.mediaId,
        commentId: args.commentId,
        groupKey,
        actorIds: actorId !== undefined ? [actorId] : [],
        itemCount: 1,
        preview: args.preview,
        updatedAt: now,
    });
}

/** `notify` everyone on the album's roster except `exclude` (and the actor). */
export async function notifyRoster(
    ctx: MutationCtx,
    album: Doc<"albums">,
    args: Omit<NotifyArgs, "recipientId" | "albumId">,
    exclude: readonly Id<"profiles">[] = [],
): Promise<void> {
    const skip = new Set(exclude);
    for (const recipientId of await albumRoster(ctx, album)) {
        if (skip.has(recipientId)) continue;
        await notify(ctx, { ...args, recipientId, albumId: album._id });
    }
}

/**
 * A photo is being deleted: drop the activity about it, and unlink it from
 * grouped "added photos" rows (which stay, minus the thumbnail).
 */
export async function clearMediaNotifications(ctx: MutationCtx, mediaId: Id<"media">): Promise<void> {
    // At most one grouped row per roster member, plus a few social rows.
    const rows = await ctx.db.query("notifications")
        .withIndex("by_mediaId", q => q.eq("mediaId", mediaId))
        .take(CLEAR_BATCH_SIZE);
    for (const row of rows) {
        if (MEDIA_SCOPED_KINDS.has(row.kind)) await ctx.db.delete(row._id);
        else await ctx.db.patch(row._id, { mediaId: undefined });
    }
}

/** A comment (or reply) was deleted: so are the notifications it raised. */
export async function clearCommentNotifications(ctx: MutationCtx, commentId: Id<"comments">): Promise<void> {
    // A comment notifies at most two people (the photo's owner, the parent's author).
    const rows = await ctx.db.query("notifications")
        .withIndex("by_commentId", q => q.eq("commentId", commentId))
        .take(10);
    for (const row of rows) await ctx.db.delete(row._id);
}

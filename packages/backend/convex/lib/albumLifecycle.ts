import { internal } from "../_generated/api";
import { Doc, Id } from "../_generated/dataModel";
import { MutationCtx } from "../_generated/server";
import { notifyRoster } from "./notifications";

export type EffectiveAlbumStatus = "active" | "archived" | "trashed";

/** Grace after event end before auto-archive (ADR-0002). */
export const ARCHIVE_GRACE_MS = 7 * 24 * 60 * 60 * 1000;

/** Time in trash before hard purge (ADR-0002). */
export const PURGE_DELAY_MS = 30 * 24 * 60 * 60 * 1000;

type LegacyAlbum = Doc<"albums"> & { isDeleted?: boolean };

/**
 * Effective status for authorization. Readers may also defensively treat
 * `active && now >= expiresAt` as archived (ADR-0002).
 *
 * Falls back to legacy `isDeleted` when `status` has not been backfilled yet.
 */
export function getEffectiveStatus(
    album: Doc<"albums">,
    now: number = Date.now(),
): EffectiveAlbumStatus {
    const legacy = album as LegacyAlbum;
    if (album.status === "trashed" || legacy.isDeleted === true) return "trashed";
    if (album.status === "archived") return "archived";
    if (album.expiresAt !== undefined && now >= album.expiresAt) return "archived";
    return "active";
}

export function albumAllowsUploads(album: Doc<"albums">, now?: number): boolean {
    return getEffectiveStatus(album, now) === "active";
}

export function albumAllowsEdits(album: Doc<"albums">, now?: number): boolean {
    return getEffectiveStatus(album, now) === "active";
}

/**
 * Not trashed. Gates writes and new entry (invites, joins, social activity).
 * Reads don't use it: a trashed album stays visible to its roster for its
 * deletion notice period (ADR-0005).
 */
export function albumIsLive(album: Doc<"albums">): boolean {
    return getEffectiveStatus(album) !== "trashed";
}

/** Default `expiresAt` = event end + grace window (ADR-0002). */
export function defaultExpiresAt(dateRange: {
    start: number;
    end?: number;
}): number {
    const eventEnd = dateRange.end ?? dateRange.start;
    return eventEnd + ARCHIVE_GRACE_MS;
}

/** Status to restore to after leaving trash. */
export function statusAfterRestore(
    album: Doc<"albums">,
    now: number = Date.now(),
): "active" | "archived" {
    if (album.expiresAt !== undefined && now >= album.expiresAt) return "archived";
    return "active";
}

/** (Re)schedule the `active → archived` flip at `expiresAt`. */
export async function rescheduleArchiveJob(
    ctx: MutationCtx,
    albumId: Id<"albums">,
    album: Doc<"albums">,
    expiresAt: number | undefined,
): Promise<void> {
    if (album.scheduledArchiveId) {
        await ctx.scheduler.cancel(album.scheduledArchiveId);
    }

    const effective = getEffectiveStatus(album);
    if (expiresAt === undefined || effective !== "active") {
        await ctx.db.patch(albumId, { scheduledArchiveId: undefined });
        return;
    }

    const scheduledArchiveId =
        expiresAt <= Date.now()
            ? await ctx.scheduler.runAfter(0, internal.albums.archiveAlbumAtExpiry, { albumId })
            : await ctx.scheduler.runAt(expiresAt, internal.albums.archiveAlbumAtExpiry, { albumId });

    await ctx.db.patch(albumId, { scheduledArchiveId });
}

/**
 * Move an album to trash and schedule its hard purge (ADR-0002, ADR-0005).
 * Members keep read-only access until `deletionScheduledAt`. Callers check
 * that the caller is the Host. No-op when the album is already trashed.
 * `updatedAt` is left alone: it means last activity, and deleting isn't any.
 */
export async function trashAlbum(
    ctx: MutationCtx,
    album: Doc<"albums">,
    now: number = Date.now(),
): Promise<void> {
    if (getEffectiveStatus(album, now) === "trashed") return;

    if (album.scheduledArchiveId) {
        await ctx.scheduler.cancel(album.scheduledArchiveId);
    }
    if (album.scheduledDeletionId) {
        await ctx.scheduler.cancel(album.scheduledDeletionId);
    }

    const deletionScheduledAt = now + PURGE_DELAY_MS;
    const scheduledDeletionId = await ctx.scheduler.runAt(
        deletionScheduledAt,
        internal.albums.purgeAlbum,
        { albumId: album._id },
    );

    await ctx.db.patch(album._id, {
        status: "trashed",
        isDeleted: true,
        deletionScheduledAt,
        scheduledDeletionId,
        scheduledArchiveId: undefined,
    });

    // ADR-0005's deletion notice, in each member's inbox.
    await notifyRoster(ctx, album, { kind: "album_trashed", actorId: album.hostId });
}

/** Cancel a trashed album's purge and bring it back (ADR-0002). Callers check the Host. */
export async function restoreTrashedAlbum(
    ctx: MutationCtx,
    album: Doc<"albums">,
): Promise<void> {
    if (album.scheduledDeletionId) {
        await ctx.scheduler.cancel(album.scheduledDeletionId);
    }

    const restoredStatus = statusAfterRestore(album);
    await ctx.db.patch(album._id, {
        status: restoredStatus,
        isDeleted: false,
        deletionScheduledAt: undefined,
        scheduledDeletionId: undefined,
    });

    const updated = await ctx.db.get(album._id);
    if (updated && restoredStatus === "active") {
        await rescheduleArchiveJob(ctx, album._id, updated, updated.expiresAt);
    }

    await notifyRoster(ctx, album, { kind: "album_restored", actorId: album.hostId });
}

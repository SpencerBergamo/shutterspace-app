import type { Album } from "@shutterspace/backend/types/Album";

const DAY_MS = 24 * 60 * 60 * 1000;

type DeletableAlbum = Pick<Album, "status" | "isDeleted" | "deletionScheduledAt">;

/** Host-deleted and waiting out its notice period before the purge (ADR-0005). */
export function isAlbumPendingDeletion(album: DeletableAlbum): boolean {
    return album.status === "trashed" || album.isDeleted === true;
}

/** Whole days left before the purge, rounded up so "today" reads as 1; null if not scheduled. */
export function daysUntilDeletion(album: DeletableAlbum, now = Date.now()): number | null {
    if (!isAlbumPendingDeletion(album) || album.deletionScheduledAt === undefined) return null;
    return Math.max(1, Math.ceil((album.deletionScheduledAt - now) / DAY_MS));
}

/** "Deletes in 12 days" / "Deletes tomorrow" / "Deleting soon". */
export function deletionCountdownLabel(album: DeletableAlbum, now = Date.now()): string {
    const days = daysUntilDeletion(album, now);
    if (days === null) return "Deleting soon";
    return days === 1 ? "Deletes tomorrow" : `Deletes in ${days} days`;
}

/** e.g. "January 17" (adds the year when it isn't this year). */
export function formatDeletionDate(album: DeletableAlbum, now = Date.now()): string | null {
    if (!isAlbumPendingDeletion(album) || album.deletionScheduledAt === undefined) return null;
    const date = new Date(album.deletionScheduledAt);
    const sameYear = date.getFullYear() === new Date(now).getFullYear();
    return date.toLocaleDateString(undefined, {
        month: "long",
        day: "numeric",
        ...(sameYear ? {} : { year: "numeric" }),
    });
}

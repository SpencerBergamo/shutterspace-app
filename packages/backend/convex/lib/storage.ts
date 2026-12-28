import { Doc, Id } from "../_generated/dataModel";
import { MutationCtx, QueryCtx } from "../_generated/server";

/**
 * Per-profile storage usage. Tracked only: there is no limit on how much a user
 * can store (per-file caps live in lib/uploadPolicy.ts).
 */

/**
 * Bytes used, read from the `storageUsage` row. Falls back to the legacy
 * `profiles.storageUsedBytes` field when no row exists yet (before
 * `backfillStorageUsage` has run, or for a profile that hasn't uploaded since).
 */
export function resolveBytesUsed(
    usage: Pick<Doc<"storageUsage">, "bytesUsed"> | null,
    profile: Pick<Doc<"profiles">, "storageUsedBytes">,
): number {
    return usage?.bytesUsed ?? profile.storageUsedBytes ?? 0;
}

/** Bytes a media row holds in storage: the original plus its grid thumbnail. */
export function mediaStorageBytes(
    media: Pick<Doc<"media">, "size" | "thumbSize">,
): number {
    return (media.size ?? 0) + (media.thumbSize ?? 0);
}

/** Apply a delta to a byte count, clamped at zero. */
export function applyStorageDelta(current: number, deltaBytes: number): number {
    return Math.max(0, current + deltaBytes);
}

export async function getStorageUsageRow(
    ctx: QueryCtx,
    profileId: Id<"profiles">,
): Promise<Doc<"storageUsage"> | null> {
    return await ctx.db
        .query("storageUsage")
        .withIndex("by_profileId", (q) => q.eq("profileId", profileId))
        .unique();
}

/** Current bytes used for a profile (storageUsage row, else legacy profile field). */
export async function getBytesUsed(
    ctx: QueryCtx,
    profile: Doc<"profiles">,
): Promise<number> {
    return resolveBytesUsed(await getStorageUsageRow(ctx, profile._id), profile);
}

/**
 * Adjust a profile's used bytes, clamped at zero.
 *
 * Writes only the `storageUsage` row, never the `profiles` document, so uploads
 * don't invalidate every query subscribed to the uploader's profile. The first
 * write for a profile seeds the row from the legacy `storageUsedBytes` field.
 */
export async function adjustStorageUsed(
    ctx: MutationCtx,
    profileId: Id<"profiles">,
    deltaBytes: number,
): Promise<void> {
    if (deltaBytes === 0) return;
    const row = await getStorageUsageRow(ctx, profileId);
    if (row) {
        await ctx.db.patch(row._id, {
            bytesUsed: applyStorageDelta(row.bytesUsed, deltaBytes),
        });
        return;
    }
    const profile = await ctx.db.get(profileId);
    if (!profile) return;
    await ctx.db.insert("storageUsage", {
        profileId,
        bytesUsed: applyStorageDelta(resolveBytesUsed(null, profile), deltaBytes),
    });
}

import { v } from "convex/values";
import { internal } from "./_generated/api";
import { Id } from "./_generated/dataModel";
import { internalMutation, MutationCtx } from "./_generated/server";
import { coverFromMedia, getLatestReadyMedia, patchCoverFromLatestReady } from "./lib/albumCover";
import { syncPublicCover } from "./lib/publicCoverSync";
import { currentPublicCoverRevision, needsPublicCoverBackfill } from "./lib/publicCover";
import { parseExifToEpoch } from "./lib/dates";
import {
    adjustStorageUsed,
    DEFAULT_STORAGE_LIMIT_BYTES,
    getStorageUsageRow,
    mediaStorageBytes,
    resolveBytesUsed,
} from "./lib/storage";

/**
 * =============================================================================
 * Backwards-compatible migrations
 * =============================================================================
 *
 * Convention:
 *   backfill*  — Phase 1. Add/populate NEW fields. KEEP legacy fields so older
 *                app versions keep working. Safe to re-run.
 *   drop*      — Phase 2. Remove LEGACY fields once every client is on the new
 *                app. Then delete those fields from schema.ts in a follow-up.
 *
 * Suggested run order (dev + prod):
 *   1. backfillAlbumMemberStatus
 *   2. backfillAlbumLifecycleAndTimes
 *   3. backfillProfileStorageAccounting  (optional: recomputes usage from media)
 *   3b. backfillStorageUsage             (copies profiles.storageUsedBytes → storageUsage)
 *   3c. removeThumbnailBytesFromUsage    (1.2.0: thumbnails stop counting toward quota)
 *   4. backfillAlbumCovers
 *   4b. backfillPublicCovers             (issue #13; run after 4, re-runnable)
 *   … later, after rollout verification …
 *   5. dropLegacyHostAlbumMemberRows
 *   6. dropLegacyAlbumLifecycleFields
 *   7. dropLegacyProfileStorageQuota
 *   8. dropAlbumThumbnails
 *   9. normalizeAlbumDateRangesAndMediaDates  (string → epoch; breaks old clients)
 *
 * Run via Convex dashboard / CLI, e.g.:
 *   npx convex run migrations:backfillAlbumMemberStatus
 *   npx convex run migrations:backfillAlbumMemberStatus --prod
 */

// -----------------------------------------------------------------------------
// ADR-0001 — membership roles & ownership
// -----------------------------------------------------------------------------

/**
 * Phase 1 (ADR-0001): backfill `albumMembers.status` for dual-read.
 *
 * - `role: 'member' | 'moderator'` → `status: 'active'` (if missing)
 * - `role: 'pending'` → `status: 'pending'` (keeps legacy role for old clients)
 * - `role: 'host'` rows are LEFT IN PLACE (old clients still list the host here;
 *   new clients derive host from `albums.hostId`)
 *
 * Does NOT delete host rows. Does NOT rewrite `role: 'pending'` → `member`.
 */
export const backfillAlbumMemberStatus = internalMutation({
    args: {},
    returns: v.object({
        total: v.number(),
        statusBackfilledActive: v.number(),
        statusBackfilledPending: v.number(),
        hostRowsLeftIntact: v.number(),
        alreadyHadStatus: v.number(),
        orphanRowsSkipped: v.number(),
    }),
    handler: async (ctx) => {
        let statusBackfilledActive = 0;
        let statusBackfilledPending = 0;
        let hostRowsLeftIntact = 0;
        let alreadyHadStatus = 0;
        let orphanRowsSkipped = 0;

        const rows = await ctx.db.query("albumMembers").collect();
        for (const row of rows) {
            const album = await ctx.db.get(row.albumId);
            if (!album) {
                orphanRowsSkipped++;
                continue;
            }

            const role = row.role as string;
            if (role === "host") {
                hostRowsLeftIntact++;
                continue;
            }

            if (row.status !== undefined) {
                alreadyHadStatus++;
                continue;
            }

            if (role === "pending") {
                await ctx.db.patch(row._id, { status: "pending" });
                statusBackfilledPending++;
                continue;
            }

            // member | moderator
            await ctx.db.patch(row._id, { status: "active" });
            statusBackfilledActive++;
        }

        return {
            total: rows.length,
            statusBackfilledActive,
            statusBackfilledPending,
            hostRowsLeftIntact,
            alreadyHadStatus,
            orphanRowsSkipped,
        };
    },
});

/**
 * Phase 2 (ADR-0001): drop legacy host membership rows + orphans.
 *
 * BREAKING for old clients that expect a `role: 'host'` row.
 * Run only after all users are on apps that derive host from `albums.hostId`.
 *
 * Also remaps lingering `role: 'pending'` → `role: 'member'` + `status: 'pending'`
 * so the role union can later be tightened to `member | moderator` only.
 */
export const dropLegacyHostAlbumMemberRows = internalMutation({
    args: {},
    returns: v.object({
        deletedHostRows: v.number(),
        deletedOrphanRows: v.number(),
        pendingRolesRemapped: v.number(),
        untouched: v.number(),
    }),
    handler: async (ctx) => {
        let deletedHostRows = 0;
        let deletedOrphanRows = 0;
        let pendingRolesRemapped = 0;
        let untouched = 0;

        const rows = await ctx.db.query("albumMembers").collect();
        for (const row of rows) {
            const album = await ctx.db.get(row.albumId);
            if (!album) {
                await ctx.db.delete(row._id);
                deletedOrphanRows++;
                continue;
            }

            const role = row.role as string;
            if (role === "host") {
                await ctx.db.delete(row._id);
                deletedHostRows++;
                continue;
            }

            if (role === "pending") {
                await ctx.db.patch(row._id, {
                    role: "member",
                    status: row.status ?? "pending",
                });
                pendingRolesRemapped++;
                continue;
            }

            untouched++;
        }

        return { deletedHostRows, deletedOrphanRows, pendingRolesRemapped, untouched };
    },
});

/** @deprecated Use backfillAlbumMemberStatus then dropLegacyHostAlbumMemberRows. */
export const dropLegacyHostMemberRows = dropLegacyHostAlbumMemberRows;

// -----------------------------------------------------------------------------
// ADR-0002 — album lifecycle + event time
// -----------------------------------------------------------------------------

/**
 * Phase 1 (ADR-0002): backfill new lifecycle/time fields. KEEP legacy fields.
 *
 * Albums:
 *   - `status` from `isDeleted` (`true` → trashed, else active) when missing
 *   - `startsAt` from `dateRange.start` (parses ISO string or uses epoch number)
 *   - leaves `isDeleted` and string `dateRange` intact for older clients
 *
 * Media:
 *   - `isDeleted: undefined` → `false`, so `paginateMedia` (index
 *     `by_album_deleted`) orders live rows strictly by `_creationTime`
 *   - leaves string `dateTaken` and `isDeleted: true` intact
 */
export const backfillAlbumLifecycleAndTimes = internalMutation({
    args: {},
    returns: v.object({
        albumsStatusBackfilled: v.number(),
        albumsStartsAtBackfilled: v.number(),
        albumsAlreadyMigrated: v.number(),
        mediaInspected: v.number(),
        mediaIsDeletedBackfilled: v.number(),
    }),
    handler: async (ctx) => {
        let albumsStatusBackfilled = 0;
        let albumsStartsAtBackfilled = 0;
        let albumsAlreadyMigrated = 0;

        const albums = await ctx.db.query("albums").collect();
        for (const album of albums) {
            const legacy = album as unknown as {
                isDeleted?: boolean;
                status?: "active" | "archived" | "trashed";
                startsAt?: number;
                dateRange?: {
                    start?: number | string;
                    end?: number | string;
                    timezone?: string;
                };
            };

            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const patch: Record<string, any> = {};

            if (legacy.status === undefined) {
                patch.status = legacy.isDeleted ? "trashed" : "active";
                albumsStatusBackfilled++;
            }

            if (legacy.startsAt === undefined && legacy.dateRange?.start !== undefined) {
                const start = legacy.dateRange.start;
                const epoch =
                    typeof start === "number" ? start : parseExifToEpoch(start);
                if (epoch !== undefined) {
                    patch.startsAt = epoch;
                    albumsStartsAtBackfilled++;
                }
            }

            if (Object.keys(patch).length > 0) {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                await ctx.db.patch(album._id, patch as any);
            } else {
                albumsAlreadyMigrated++;
            }
        }

        let mediaIsDeletedBackfilled = 0;
        const media = await ctx.db.query("media").collect();
        for (const m of media) {
            if (m.isDeleted !== undefined) continue;
            await ctx.db.patch(m._id, { isDeleted: false });
            mediaIsDeletedBackfilled++;
        }

        return {
            albumsStatusBackfilled,
            albumsStartsAtBackfilled,
            albumsAlreadyMigrated,
            mediaInspected: media.length,
            mediaIsDeletedBackfilled,
        };
    },
});

/**
 * Phase 2a (ADR-0002): drop legacy `albums.isDeleted`.
 *
 * BREAKING for old clients that read `albums.isDeleted`.
 * Prefer after `backfillAlbumLifecycleAndTimes` and full new-app rollout.
 *
 * `media.isDeleted` is deliberately kept: it is the pagination key of
 * `media.by_album_deleted`, and clearing it on live rows would break
 * `paginateMedia` ordering (and on `true` rows would resurrect them).
 */
export const dropLegacyAlbumLifecycleFields = internalMutation({
    args: {},
    returns: v.object({
        albumsClearedIsDeleted: v.number(),
    }),
    handler: async (ctx) => {
        let albumsClearedIsDeleted = 0;

        const albums = await ctx.db.query("albums").collect();
        for (const album of albums) {
            const legacy = album as unknown as { isDeleted?: boolean };
            if (legacy.isDeleted === undefined) continue;
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            await ctx.db.patch(album._id, { isDeleted: undefined } as any);
            albumsClearedIsDeleted++;
        }

        return { albumsClearedIsDeleted };
    },
});

/**
 * Phase 2b (ADR-0002): normalize string timestamps → epoch ms (+ timezone).
 *
 * BREAKING for old clients that expect ISO-string `dateRange` / `dateTaken`.
 * Run after old clients are gone. Then tighten schema unions to numbers only.
 */
export const normalizeAlbumDateRangesAndMediaDates = internalMutation({
    args: {},
    returns: v.object({
        albumDateRangesNormalized: v.number(),
        mediaDatesNormalized: v.number(),
        skipped: v.number(),
    }),
    handler: async (ctx) => {
        let albumDateRangesNormalized = 0;
        let mediaDatesNormalized = 0;
        let skipped = 0;

        const albums = await ctx.db.query("albums").collect();
        for (const album of albums) {
            const dr = album.dateRange as
                | { start: string; end?: string }
                | { start: number; end?: number; timezone: string }
                | undefined;
            if (!dr) {
                skipped++;
                continue;
            }
            if (typeof dr.start === "number" && "timezone" in dr) {
                skipped++;
                continue;
            }

            const start = parseExifToEpoch(String(dr.start));
            if (start === undefined) {
                skipped++;
                continue;
            }
            const end =
                "end" in dr && dr.end !== undefined
                    ? parseExifToEpoch(String(dr.end))
                    : undefined;

            await ctx.db.patch(album._id, {
                dateRange: {
                    start,
                    ...(end !== undefined ? { end } : {}),
                    timezone: "UTC",
                },
                startsAt: album.startsAt ?? start,
            });
            albumDateRangesNormalized++;
        }

        const media = await ctx.db.query("media").collect();
        for (const m of media) {
            if (typeof m.dateTaken !== "string") {
                skipped++;
                continue;
            }
            const epoch = parseExifToEpoch(m.dateTaken);
            if (epoch === undefined) {
                skipped++;
                continue;
            }
            await ctx.db.patch(m._id, { dateTaken: epoch });
            mediaDatesNormalized++;
        }

        return { albumDateRangesNormalized, mediaDatesNormalized, skipped };
    },
});

/** @deprecated Use backfillAlbumLifecycleAndTimes + drop/normalize phase-2 migrations. */
export const migrateAlbumLifecycleAndTimes = backfillAlbumLifecycleAndTimes;

// -----------------------------------------------------------------------------
// ADR-0004 — storage accounting
// -----------------------------------------------------------------------------

/**
 * Phase 1 (ADR-0004): recompute usage from media into `storageUsage` and
 * backfill missing `storageLimitBytes`. KEEPS legacy `storageQuota` for older
 * clients. Does not write `profiles.storageUsedBytes` (see backfillStorageUsage).
 * Safe to re-run: overwrites each profile's usage with the recomputed total.
 */
export const backfillProfileStorageAccounting = internalMutation({
    args: {},
    returns: v.object({
        profilesPatched: v.number(),
    }),
    handler: async (ctx) => {
        const media = await ctx.db.query("media").collect();
        const usedByProfile = new Map<string, number>();
        for (const m of media) {
            // Skip soft-deleted media still present during the dual-write window.
            if ((m as { isDeleted?: boolean }).isDeleted) continue;
            const prev = usedByProfile.get(m.createdBy) ?? 0;
            usedByProfile.set(m.createdBy, prev + mediaStorageBytes(m));
        }

        let profilesPatched = 0;
        const profiles = await ctx.db.query("profiles").collect();
        for (const profile of profiles) {
            const legacy = profile as unknown as {
                storageLimitBytes?: number;
            };

            await setStorageUsage(ctx, profile._id, usedByProfile.get(profile._id) ?? 0);
            if (legacy.storageLimitBytes === undefined) {
                await ctx.db.patch(profile._id, {
                    storageLimitBytes: DEFAULT_STORAGE_LIMIT_BYTES,
                });
            }
            profilesPatched++;
        }

        return { profilesPatched };
    },
});

/** Media rows per `removeThumbnailBytesFromUsage` page. */
const THUMB_USAGE_BATCH = 200;

/**
 * 1.2.0: grid thumbnails are no longer billed to the uploader. Rows committed
 * before that added `size + thumbSize` to `storageUsage`; this credits each one's
 * `thumbSize` back and sets `thumbExcludedFromUsage`, which is what makes
 * `mediaStorageBytes` (and so every later delete) leave the thumbnail out.
 *
 * Idempotent per row (marked rows are skipped), so it is safe to re-run or to run
 * while uploads continue: rows committed after deploy are already marked. One page
 * per run; schedules itself for the next.
 *
 *   npx convex run migrations:removeThumbnailBytesFromUsage
 *   npx convex run migrations:removeThumbnailBytesFromUsage '{"dryRun":true}'
 */
export const removeThumbnailBytesFromUsage = internalMutation({
    args: {
        cursor: v.optional(v.union(v.string(), v.null())),
        dryRun: v.optional(v.boolean()),
    },
    returns: v.object({
        scanned: v.number(),
        credited: v.number(),
        bytesCredited: v.number(),
        isDone: v.boolean(),
    }),
    handler: async (ctx, { cursor, dryRun }) => {
        const page = await ctx.db.query("media").paginate({ cursor: cursor ?? null, numItems: THUMB_USAGE_BATCH });

        let credited = 0;
        let bytesCredited = 0;
        for (const m of page.page) {
            if (m.thumbExcludedFromUsage || !m.thumbSize) continue;
            credited++;
            bytesCredited += m.thumbSize;
            if (dryRun) continue;
            await adjustStorageUsed(ctx, m.createdBy, -m.thumbSize);
            await ctx.db.patch(m._id, { thumbExcludedFromUsage: true });
        }

        // A dry run reports one page only; it doesn't walk the table.
        if (!page.isDone && !dryRun) {
            await ctx.scheduler.runAfter(0, internal.migrations.removeThumbnailBytesFromUsage, {
                cursor: page.continueCursor,
            });
        }

        return { scanned: page.page.length, credited, bytesCredited, isDone: page.isDone };
    },
});

/**
 * Phase 2 (ADR-0004): drop legacy `storageQuota`.
 *
 * BREAKING for old clients that read/write `storageQuota`.
 */
export const dropLegacyProfileStorageQuota = internalMutation({
    args: {},
    returns: v.object({
        profilesCleared: v.number(),
    }),
    handler: async (ctx) => {
        let profilesCleared = 0;
        const profiles = await ctx.db.query("profiles").collect();
        for (const profile of profiles) {
            const legacy = profile as unknown as { storageQuota?: number };
            if (legacy.storageQuota === undefined) continue;
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            await ctx.db.patch(profile._id, { storageQuota: undefined } as any);
            profilesCleared++;
        }
        return { profilesCleared };
    },
});

/** @deprecated Use backfillProfileStorageAccounting then dropLegacyProfileStorageQuota. */
export const migrateStorageAccounting = backfillProfileStorageAccounting;

async function setStorageUsage(
    ctx: MutationCtx,
    profileId: Id<"profiles">,
    bytesUsed: number,
): Promise<void> {
    const row = await getStorageUsageRow(ctx, profileId);
    if (row) {
        if (row.bytesUsed !== bytesUsed) await ctx.db.patch(row._id, { bytesUsed });
    } else {
        await ctx.db.insert("storageUsage", { profileId, bytesUsed });
    }
}

/**
 * Issue #12: move the storage counter off `profiles` into `storageUsage`.
 *
 * Creates a `storageUsage` row from `profiles.storageUsedBytes` for every
 * profile that doesn't have one. Profiles that already have a row (from an
 * earlier run, or created lazily by `adjustStorageUsed` after deploy) are left
 * alone, so running this more than once is safe and never double-counts.
 * The legacy profile field is not modified.
 */
export const backfillStorageUsage = internalMutation({
    args: {},
    returns: v.object({
        rowsCreated: v.number(),
        alreadyHadRow: v.number(),
    }),
    handler: async (ctx) => {
        let rowsCreated = 0;
        let alreadyHadRow = 0;

        const profiles = await ctx.db.query("profiles").collect();
        for (const profile of profiles) {
            if (await getStorageUsageRow(ctx, profile._id)) {
                alreadyHadRow++;
                continue;
            }
            await ctx.db.insert("storageUsage", {
                profileId: profile._id,
                bytesUsed: resolveBytesUsed(null, profile),
            });
            rowsCreated++;
        }

        return { rowsCreated, alreadyHadRow };
    },
});

// -----------------------------------------------------------------------------
// Album covers (denormalized `cover` + legacy `thumbnail`)
// -----------------------------------------------------------------------------

/**
 * Phase 1: backfill denormalized `cover` from legacy `thumbnail`.
 * KEEPS `thumbnail` for older clients.
 */
export const backfillAlbumCovers = internalMutation({
    args: {},
    returns: v.object({
        albumsMigrated: v.number(),
        albumsSkippedMissingMedia: v.number(),
        albumsAlreadyHadCover: v.number(),
    }),
    handler: async (ctx) => {
        let albumsMigrated = 0;
        let albumsSkippedMissingMedia = 0;
        let albumsAlreadyHadCover = 0;

        const albums = await ctx.db.query("albums").collect();
        for (const album of albums) {
            const legacy = album as unknown as {
                thumbnail?: Id<"media">;
                cover?: unknown;
            };

            if (legacy.cover) {
                albumsAlreadyHadCover++;
                continue;
            }
            if (!legacy.thumbnail) continue;

            const media = await ctx.db.get(legacy.thumbnail);
            if (!media) {
                albumsSkippedMissingMedia++;
                continue;
            }

            await ctx.db.patch(album._id, {
                cover: coverFromMedia(media),
            });
            albumsMigrated++;
        }

        return { albumsMigrated, albumsSkippedMissingMedia, albumsAlreadyHadCover };
    },
});

/**
 * Phase 2: drop legacy `thumbnail` once every client reads `cover`.
 * Then remove `thumbnail` from schema.ts.
 */
export const dropAlbumThumbnails = internalMutation({
    args: {},
    returns: v.object({
        albumsCleared: v.number(),
    }),
    handler: async (ctx) => {
        let albumsCleared = 0;

        const albums = await ctx.db.query("albums").collect();
        for (const album of albums) {
            const legacy = album as unknown as {
                thumbnail?: Id<"media">;
            };
            if (legacy.thumbnail === undefined) continue;

            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            await ctx.db.patch(album._id, { thumbnail: undefined } as any);
            albumsCleared++;
        }

        return { albumsCleared };
    },
});

// -----------------------------------------------------------------------------
// Issue #13: public cover copies (`albums.publicCoverKey`)
// -----------------------------------------------------------------------------

const PUBLIC_COVER_BACKFILL_BATCH = 50;
/** Spacing between batches so copy actions don't all start at once. */
const PUBLIC_COVER_BACKFILL_BATCH_DELAY_MS = 2_000;

/**
 * Phase 1: schedule a public cover copy for every non-trashed album that has a
 * cover but no `publicCoverKey`. Processes one page per run and schedules itself for
 * the next page, so no single mutation reads the whole table.
 *
 * Safe to run more than once: it never bumps the cover revision, and
 * `albums.finalizePublicCover` stores only the first copy per revision (later
 * duplicates delete their own object). Albums whose copy already landed are skipped.
 *
 *   npx convex run migrations:backfillPublicCovers
 */
export const backfillPublicCovers = internalMutation({
    args: {
        cursor: v.optional(v.union(v.string(), v.null())),
        batchSize: v.optional(v.number()),
    },
    returns: v.object({
        scanned: v.number(),
        scheduled: v.number(),
        isDone: v.boolean(),
    }),
    handler: async (ctx, { cursor, batchSize }) => {
        const numItems = Math.min(Math.max(1, Math.floor(batchSize ?? PUBLIC_COVER_BACKFILL_BATCH)), 200);
        const page = await ctx.db.query("albums").paginate({ cursor: cursor ?? null, numItems });

        let scheduled = 0;
        for (const album of page.page) {
            if (!needsPublicCoverBackfill(album)) continue;
            await ctx.scheduler.runAfter(0, internal.r2.publishAlbumCover, {
                albumId: album._id,
                revision: currentPublicCoverRevision(album),
            });
            scheduled++;
        }

        if (!page.isDone) {
            await ctx.scheduler.runAfter(
                PUBLIC_COVER_BACKFILL_BATCH_DELAY_MS,
                internal.migrations.backfillPublicCovers,
                { cursor: page.continueCursor, batchSize: numItems },
            );
        }

        return { scanned: page.page.length, scheduled, isDone: page.isDone };
    },
});

/**
 * One-off repair (Dec 2026). The first hourly `reconcilePendingVideos` run marked
 * 35 long-stuck prod videos ready, and the old status mutation made each one the
 * cover of its dynamic-cover album even when newer media existed. Puts those
 * albums back on their newest ready media. Re-runnable; `dryRun` reports only.
 */
export const repairDynamicVideoCovers = internalMutation({
    args: { dryRun: v.optional(v.boolean()) },
    handler: async (ctx, { dryRun }) => {
        const repaired: { albumId: Id<"albums">; from: Id<"media">; to: Id<"media"> | null }[] = [];
        for (const album of await ctx.db.query("albums").collect()) {
            const cover = album.cover;
            if (!album.isDynamicThumbnail || cover?.type !== "video" || !cover.mediaId) continue;
            const latest = await getLatestReadyMedia(ctx, album._id);
            if (latest?._id === cover.mediaId) continue;
            repaired.push({ albumId: album._id, from: cover.mediaId, to: latest?._id ?? null });
            if (dryRun) continue;
            await patchCoverFromLatestReady(ctx, album._id);
            await syncPublicCover(ctx, album._id, cover);
        }
        return { dryRun: !!dryRun, count: repaired.length, repaired };
    },
});

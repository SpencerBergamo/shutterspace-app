import { Id } from "../_generated/dataModel";

/**
 * Index range for the non-deleted media of one album on `media.by_album_deleted`
 * (`[albumId, isDeleted, _creationTime]`).
 *
 * `isDeleted < true` selects both `false` (every row written by current code)
 * and `undefined` (legacy rows; missing fields sort before all other values in
 * Convex indexes), and excludes legacy soft-deleted `true` rows. The range is
 * applied by the index, so pagination never returns short pages.
 *
 * Ordering: within the range rows sort by `isDeleted` then `_creationTime`, so
 * until `backfillAlbumLifecycleAndTimes` normalizes legacy `undefined` → `false`
 * those legacy rows come after the `false` rows instead of interleaving by time.
 * Once the migration has run every live row is `false` and order is exactly
 * `_creationTime`, matching the previous `by_albumId` ordering.
 */
export function liveMediaInAlbum(albumId: Id<"albums">) {
    return <
        R,
        B extends { lt(field: "isDeleted", value: boolean): R },
    >(q: { eq(field: "albumId", value: Id<"albums">): B }): R =>
        q.eq("albumId", albumId).lt("isDeleted", true);
}

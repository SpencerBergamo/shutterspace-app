import { coverCacheKey } from "@shutterspace/backend/convex/lib/albumCover";
import { publicCoverUrl } from "@shutterspace/backend/convex/lib/publicCover";
import { AlbumCover } from "@shutterspace/backend/types/Album";

/**
 * Issue #13: how to load an album's cover.
 * - `public`: the album has a copy in the public covers bucket; the URL is built
 *   locally (no Convex call) and is immutable, so the key doubles as cache key.
 * - `signed`: legacy album not backfilled yet, or the copy is still in flight;
 *   fall back to the deprecated `albums.getAlbumCoverUrl` action.
 * - `none`: the album has no cover.
 */
export type AlbumCoverSource =
    | { kind: "public"; url: string; cacheKey: string }
    | { kind: "signed"; identity: string }
    | { kind: "none" };

export function resolveAlbumCoverSource(
    cover: AlbumCover | null | undefined,
    publicCoverKey: string | null | undefined,
): AlbumCoverSource {
    const url = publicCoverUrl(publicCoverKey);
    if (url && publicCoverKey) return { kind: "public", url, cacheKey: publicCoverKey };
    if (cover) return { kind: "signed", identity: coverCacheKey(cover) };
    return { kind: "none" };
}

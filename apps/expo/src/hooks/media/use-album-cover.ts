import { api } from "@shutterspace/backend/convex/_generated/api";
import { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import { AlbumCover } from "@shutterspace/backend/types/Album";
import { useAction } from "convex/react";
import { useEffect, useState } from "react";
import { resolveAlbumCoverSource } from "@/src/lib/albumCoverSource";
import {
    albumCoverCacheKey,
    ensureDeliveryUrl,
    getDeliveryUrlSync,
    type DeliveryEntry,
} from "@/src/lib/mediaDeliveryCache";

interface UseAlbumCoverResult {
    requesting: boolean;
    coverUrl: string | undefined | null;
    /** Gallery media id when the cover is backed by (or linked to) a media row. */
    mediaId: Id<"media"> | undefined | null;
    /** expo-image cache key for `coverUrl`. */
    cacheKey: string | undefined;
}

interface UseAlbumCoverOptions {
    cover?: AlbumCover | null;
    /** `album.publicCoverKey`: when set, the cover loads from the public bucket. */
    publicCoverKey?: string | null;
    inviteCode?: string;
}

const DEFAULT_TTL_MS = 55 * 60 * 1000;

/**
 * Resolve the album cover URL. Albums with a `publicCoverKey` load straight from the
 * public covers domain with no Convex call (issue #13). Others (not backfilled yet, or
 * a new copy still in flight) fall back to a signed URL from `getAlbumCoverUrl`.
 * Pass `cover` and `publicCoverKey` from the parent albums query so list cells stay
 * query-free.
 */
export default function useAlbumCover(
    albumId: Id<"albums">,
    options: UseAlbumCoverOptions = {},
): UseAlbumCoverResult {
    const { cover, publicCoverKey, inviteCode } = options;
    const getAlbumCoverUrl = useAction(api.albums.getAlbumCoverUrl);

    const source = resolveAlbumCoverSource(cover, publicCoverKey);
    // Only the signed fallback needs a Convex call.
    const identity = source.kind === "signed" ? source.identity : undefined;
    const signedCacheKey = albumCoverCacheKey(albumId, identity ?? "empty");

    // Result of the last fetch, tagged with the key it was for, so a cover change
    // reads as "requesting" without resetting state synchronously in the effect.
    const [fetched, setFetched] = useState<{ key: string; url: string | null } | null>(null);

    useEffect(() => {
        if (!identity) return;

        let cancelled = false;
        ensureDeliveryUrl(
            signedCacheKey,
            "album_cover",
            async (): Promise<DeliveryEntry | null> => {
                const url = await getAlbumCoverUrl({ albumId, ...(inviteCode ? { inviteCode } : {}) });
                if (!url) return null;
                return { url, expiresAt: Date.now() + DEFAULT_TTL_MS };
            },
        )
            .then((entry) => {
                if (!cancelled) setFetched({ key: signedCacheKey, url: entry?.url ?? null });
            })
            .catch((e) => {
                console.error("Failed to get album cover: ", e);
                if (!cancelled) setFetched({ key: signedCacheKey, url: null });
            });

        return () => {
            cancelled = true;
        };
    }, [albumId, identity, signedCacheKey, inviteCode, getAlbumCoverUrl]);

    const mediaId = cover?.mediaId;

    if (source.kind === "public") {
        return { requesting: false, coverUrl: source.url, mediaId, cacheKey: source.cacheKey };
    }
    if (!identity) {
        return { requesting: false, coverUrl: null, mediaId, cacheKey: undefined };
    }

    const cached = getDeliveryUrlSync(signedCacheKey, "album_cover");
    const settled = fetched?.key === signedCacheKey ? fetched : null;
    // A failed refresh keeps showing a still-cached URL.
    const coverUrl = settled?.url ?? cached ?? (settled ? null : undefined);

    return {
        requesting: !settled && !cached,
        coverUrl,
        mediaId,
        cacheKey: identity,
    };
}

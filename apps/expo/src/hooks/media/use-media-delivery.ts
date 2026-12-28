import { api } from "@shutterspace/backend/convex/_generated/api";
import { Media } from "@shutterspace/backend/types/Media";
import { useAction } from "convex/react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
    ensureDeliveryUrl,
    getDeliveryUrlSync,
    invalidateDeliveryEntry,
    mediaDeliveryArgs,
    mediaDeliveryTarget,
    mediaImageCacheKey,
    peekDeliveryEntry,
    videoPlaybackKey,
    type MediaDeliveryVariant,
} from "@/src/lib/mediaDeliveryCache";

interface UseMediaDeliveryProps {
    media: Media | undefined;
    /**
     * "grid" (default): image thumbnail / tile-sized video still.
     * "viewer": original image / full-size video poster, cached separately.
     */
    variant?: MediaDeliveryVariant;
}

interface UseMediaDeliveryResult {
    requesting: boolean;
    /** Signed URL of the requested rendition (the name predates the viewer variant). */
    thumbnail: string | undefined | null;
    /** expo-image `cacheKey` for that rendition; distinct per variant. */
    imageCacheKey: string | undefined;
    handleImageError: () => Promise<void>;
    requestingVideo: boolean;
    requestVideo: () => Promise<string | undefined>;
}

/**
 * Resolve a signed gallery image / video playback URL with warm cache.
 * Misses are coalesced with every other caller of the same variant (tiles and
 * the album prefetch, or viewer pages) into one batched `getMediaDeliveryUrls`
 * call per window.
 */
export default function useMediaDelivery({
    media,
    variant = "grid",
}: UseMediaDeliveryProps): UseMediaDeliveryResult {
    const getVideoPlayback = useAction(api.cloudflare.getVideoPlayback);
    const getMediaDeliveryUrls = useAction(api.mediaDelivery.getMediaDeliveryUrls);

    const mediaId = media?._id;
    const albumId = media?.albumId;
    const target = mediaId ? mediaDeliveryTarget(mediaId, variant) : undefined;
    const cacheKey = target?.key;
    const purpose = target?.purpose ?? "media_thumbnail";
    const resolve = target?.resolve;
    const syncUrl = cacheKey ? getDeliveryUrlSync(cacheKey, purpose) : undefined;
    // The effect keys on these, not on `media` itself: realtime updates replace the
    // object even when nothing that affects the URL changed, and re-resolving every
    // mounted tile on each update made big albums janky.
    const hasMedia = !!media;
    const mediaStatus = media?.status;

    const [thumbnail, setThumbnail] = useState<string | undefined | null>(syncUrl);
    const [requesting, setRequesting] = useState(syncUrl === undefined && !!media);

    // FlashList recycles tiles: the same instance gets a different item, keeping this
    // state. Reset it during render (not in an effect) so a recycled tile never paints
    // the previous item's image, and picks up a cached URL on its very first frame.
    const [stateKey, setStateKey] = useState(cacheKey);
    if (stateKey !== cacheKey) {
        setStateKey(cacheKey);
        setThumbnail(syncUrl);
        setRequesting(syncUrl === undefined && !!media);
    }
    const [requestingVideo, setRequestingVideo] = useState(false);
    const generationRef = useRef(0);

    useEffect(() => {
        generationRef.current += 1;
        const generation = generationRef.current;

        if (!hasMedia || !mediaId || !albumId || !cacheKey || !resolve) {
            setThumbnail(undefined);
            setRequesting(false);
            return;
        }

        if (mediaStatus !== "ready") {
            setThumbnail(undefined);
            setRequesting(false);
            return;
        }

        const existing = getDeliveryUrlSync(cacheKey, purpose);
        if (existing) {
            setThumbnail(existing);
            setRequesting(false);
        } else {
            setRequesting(true);
        }

        let cancelled = false;

        (async () => {
            const entry = await resolve(albumId, mediaId, (mediaIds) =>
                getMediaDeliveryUrls({ albumId, mediaIds, ...mediaDeliveryArgs(variant) }),
            );

            if (cancelled || generation !== generationRef.current) return;

            if (entry) {
                setThumbnail(entry.url);
            } else if (!existing) {
                setThumbnail(null);
            }
            setRequesting(false);
        })().catch((e) => {
            console.error("Error resolving media delivery URL:", e);
            if (!cancelled && generation === generationRef.current) {
                setThumbnail(existing ?? null);
                setRequesting(false);
            }
        });

        return () => {
            cancelled = true;
        };
    }, [hasMedia, mediaStatus, mediaId, albumId, cacheKey, purpose, resolve, variant, getMediaDeliveryUrls]);

    const handleImageError = useCallback(async () => {
        if (!media || !mediaId || !albumId || !cacheKey || !resolve) return;

        invalidateDeliveryEntry(cacheKey, purpose);
        setRequesting(true);

        try {
            const entry = await resolve(
                albumId,
                mediaId,
                (mediaIds) => getMediaDeliveryUrls({ albumId, mediaIds, ...mediaDeliveryArgs(variant) }),
                { force: true },
            );
            setThumbnail(entry?.url ?? null);
        } catch (e) {
            console.error("Error refreshing media delivery URL:", e);
            setThumbnail(null);
        } finally {
            setRequesting(false);
        }
    }, [media, mediaId, albumId, cacheKey, purpose, resolve, variant, getMediaDeliveryUrls]);

    const requestVideo = useCallback(async (): Promise<string | undefined> => {
        if (!media || media.identifier.type !== "video") return undefined;

        const key = videoPlaybackKey(media._id);
        setRequestingVideo(true);

        try {
            const entry = await ensureDeliveryUrl(
                key,
                "video_playback",
                async () => {
                    const playback = await getVideoPlayback({
                        albumId: media.albumId,
                        videoUID: media.identifier.type === "video"
                            ? media.identifier.videoUid
                            : "",
                    });
                    if (!playback?.url) return null;
                    return { url: playback.url, expiresAt: playback.expiresAt };
                },
            );
            return entry?.url;
        } catch (e) {
            console.error("Error requesting video playback:", e);
            return undefined;
        } finally {
            setRequestingVideo(false);
        }
    }, [media, getVideoPlayback]);

    // Keep displayed URL if we already have a stale entry while refreshing.
    const displayThumbnail =
        thumbnail ??
        (cacheKey ? peekDeliveryEntry(cacheKey, purpose)?.url : undefined);

    return {
        requesting,
        thumbnail: displayThumbnail === undefined ? thumbnail : displayThumbnail,
        imageCacheKey: mediaId ? mediaImageCacheKey(mediaId, variant) : undefined,
        handleImageError,
        requestingVideo,
        requestVideo,
    };
}

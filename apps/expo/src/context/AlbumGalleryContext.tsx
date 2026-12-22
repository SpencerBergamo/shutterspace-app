import {
    useInfiniteMediaList,
    type MediaListItem,
    type MediaListStatus,
} from "@/src/hooks/media/use-infinite-media-list";
import { getAlbumSnapshot, rememberAlbum } from "@/src/lib/albumSnapshotCache";
import {
    getDeliveryUrlSync,
    mediaDeliveryArgs,
    mediaThumbnailKey,
    resolveMediaThumbnail,
} from "@/src/lib/mediaDeliveryCache";
import type { MediaView } from "@/src/lib/albumMediaView";
import { useAlbumMediaView } from "@/src/store/useAlbumPreferences";
import type { PendingUpload } from "@/src/store/useMediaStore";
import { api } from "@shutterspace/backend/convex/_generated/api";
import { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import { Album } from "@shutterspace/backend/types/Album";
import { Media } from "@shutterspace/backend/types/Media";
import { useAction, useQuery } from "convex/react";
import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    type ReactNode,
} from "react";
import { InteractionManager } from "react-native";

interface AlbumGalleryContextValue {
    albumId: Id<"albums">;
    /** Live query result, or last-known snapshot while Convex reconnects. */
    album: Album | null | undefined;
    /** Grid cells: in-flight uploads for this album, then committed media. */
    items: MediaListItem[];
    /** Committed media (what the viewer pages through). */
    media: Media[];
    /** This album's uploads that haven't landed as media yet. */
    uploads: PendingUpload[];
    status: MediaListStatus;
    loadMore: () => void;
    /** How the media is ordered or filtered (shared by the grid and the viewer). */
    view: MediaView;
    /** True only on cold first load with no snapshot. */
    isLoading: boolean;
    prefetchDelivery: (mediaIds?: Id<"media">[]) => Promise<void>;
}

const AlbumGalleryContext = createContext<AlbumGalleryContextValue | null>(null);

interface AlbumGalleryProviderProps {
    albumId: Id<"albums">;
    children: ReactNode;
}

/**
 * Shared realtime album media subscription for grid + viewer.
 * Also batch-hydrates signed delivery URLs for each loaded page.
 */
export function AlbumGalleryProvider({
    albumId,
    children,
}: AlbumGalleryProviderProps) {
    const liveAlbum = useQuery(api.albums.queryAlbum, { albumId });
    const view = useAlbumMediaView(albumId);
    const { items, media, uploads, status, loadMore, isLoading: mediaLoading } =
        useInfiniteMediaList(albumId, view);
    const getMediaDeliveryUrls = useAction(api.mediaDelivery.getMediaDeliveryUrls);

    useEffect(() => {
        if (liveAlbum) rememberAlbum(liveAlbum);
    }, [liveAlbum]);

    const snapshot = getAlbumSnapshot(albumId);
    const album: Album | null | undefined =
        liveAlbum === undefined ? snapshot : liveAlbum;

    const prefetchDelivery = useCallback(
        async (mediaIds?: Id<"media">[]) => {
            const ids =
                mediaIds ??
                media.filter((m) => m.status === "ready").map((m) => m._id);
            if (ids.length === 0) return;

            const fetchBatch = (batch: Id<"media">[]) =>
                getMediaDeliveryUrls({ albumId, mediaIds: batch, ...mediaDeliveryArgs("grid") });

            // Signs URLs only, so a tile has its URL the moment it mounts. No image
            // prefetch: `Image.prefetch` caches by URL, but tiles read by `cacheKey`,
            // so every prefetched thumbnail was downloaded twice. Shares in-flight
            // requests with tiles; fresh cache hits are no-ops, misses are batched.
            let firstError: unknown;
            await Promise.all(
                ids
                    .filter((mediaId) => !getDeliveryUrlSync(mediaThumbnailKey(mediaId), "media_thumbnail"))
                    .map(async (mediaId) => {
                        try {
                            await resolveMediaThumbnail(albumId, mediaId, fetchBatch);
                        } catch (e) {
                            firstError ??= e;
                        }
                    }),
            );
            if (firstError) {
                console.error("Failed to batch-sign media delivery URLs:", firstError);
            }
        },
        [albumId, media, getMediaDeliveryUrls],
    );

    // Warm only media that hasn't been prefetched yet. `media` changes on every new
    // page and every realtime update; re-walking the whole list each time meant
    // hundreds of cache lookups, signing calls and image prefetches in a big album.
    const prefetchedRef = useRef<{ key: string; ids: Set<Id<"media">> }>({ key: "", ids: new Set() });
    useEffect(() => {
        const key = `${albumId}:${view}`;
        if (prefetchedRef.current.key !== key) {
            prefetchedRef.current = { key, ids: new Set() };
        }
        const seen = prefetchedRef.current.ids;
        const fresh = media
            .filter((m) => m.status === "ready" && !seen.has(m._id))
            .map((m) => m._id);
        if (fresh.length === 0) return;
        // Let the open transition and the first tiles go first; they fetch what they show.
        // Marked as seen only once it runs, so a cancelled task's items are retried.
        const task = InteractionManager.runAfterInteractions(() => {
            for (const id of fresh) seen.add(id);
            void prefetchDelivery(fresh);
        });
        return () => task.cancel();
    }, [albumId, view, media, prefetchDelivery]);

    const isLoading =
        liveAlbum === undefined && !snapshot && mediaLoading && media.length === 0;

    const value = useMemo<AlbumGalleryContextValue>(
        () => ({
            albumId,
            album,
            items,
            media,
            uploads,
            status,
            loadMore,
            view,
            isLoading,
            prefetchDelivery,
        }),
        [
            albumId,
            album,
            items,
            media,
            uploads,
            status,
            loadMore,
            view,
            isLoading,
            prefetchDelivery,
        ],
    );

    return (
        <AlbumGalleryContext.Provider value={value}>
            {children}
        </AlbumGalleryContext.Provider>
    );
}

export function useAlbumGallery(): AlbumGalleryContextValue {
    const ctx = useContext(AlbumGalleryContext);
    if (!ctx) {
        throw new Error("useAlbumGallery must be used within AlbumGalleryProvider");
    }
    return ctx;
}

export function useAlbumGalleryOptional(): AlbumGalleryContextValue | null {
    return useContext(AlbumGalleryContext);
}

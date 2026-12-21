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
import { Image } from "expo-image";
import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    type ReactNode,
} from "react";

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

            // Shares in-flight requests with tiles; fresh cache hits are no-ops,
            // misses are coalesced into batched calls.
            let firstError: unknown;
            await Promise.all(
                ids.map(async (mediaId) => {
                    const previous = getDeliveryUrlSync(
                        mediaThumbnailKey(mediaId),
                        "media_thumbnail",
                    );
                    try {
                        const entry = await resolveMediaThumbnail(albumId, mediaId, fetchBatch);
                        if (entry && entry.url !== previous) {
                            void Image.prefetch(entry.url).catch(() => undefined);
                        }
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

    useEffect(() => {
        if (media.length === 0) return;
        void prefetchDelivery();
    }, [media, prefetchDelivery]);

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

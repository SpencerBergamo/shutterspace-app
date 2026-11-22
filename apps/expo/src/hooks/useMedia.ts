import { api } from "@shutterspace/backend/convex/_generated/api";
import { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import { Media } from "@shutterspace/backend/types/Media";
import { ValidatedAsset } from "@/src/utils/mediaHelper";
import { useQuery } from "convex/react";
import { useCallback, useMemo, useRef } from "react";
import { PendingUpload, useMediaStore } from "../store/useMediaStore";
import { uploadAssetFromPicker, useMediaUpload } from "./use-media-upload";

interface UseMediaResult {
    media: Media[] | undefined;
    pendingMedia: PendingUpload[];
    displayMedia: DisplayMedia[];
    uploadMedia: (assets: ValidatedAsset[]) => Promise<void>;
    removePendingMedia: (assetId: string) => void;
    retryPendingMedia: (assetId: string) => Promise<void>;
    retryAllFailedUploads: () => Promise<void>;
    clearFailedUploads: () => void;
}

export type DisplayMedia = PendingUpload | Media;

export const useMedia = (albumId: Id<'albums'>): UseMediaResult => {
    const media = useQuery(api.media.getMediaForAlbum, albumId ? { albumId } : "skip");
    const { enqueue } = useMediaUpload();

    // Subscribe to the raw pendingUploads object to avoid infinite loops
    const pendingUploads = useMediaStore(state => state.pendingUploads);
    const emptyArray = useRef<PendingUpload[]>([]).current;

    // Filter pending uploads for this album in useMemo
    const pendingMedia = useMemo(() => {
        const uploads = Object.values(pendingUploads).filter(p => p.albumId === albumId);
        return uploads.length > 0 ? uploads : emptyArray;
    }, [pendingUploads, albumId, emptyArray]);

    // get actions for this album only
    const {
        removePendingMedia,
        clearFailedUploads,
    } = useMediaStore.getState();

    const displayMedia = useMemo(() => {
        if (media === undefined) return pendingMedia;

        return [
            ...pendingMedia,
            ...(media ?? []),
        ] as DisplayMedia[];
    }, [media, pendingMedia]);

    const uploadMedia = useCallback(
       async (assets: ValidatedAsset[]) => {
          // Queued: uploads run in the background and retry on network failures (see useMediaStore).
          for (const asset of assets) enqueue(albumId, uploadAssetFromPicker(asset));
       },
       [albumId, enqueue],
    );

    return {
        media,
        pendingMedia,
        displayMedia,
        uploadMedia,
        removePendingMedia,
        retryPendingMedia: async (id) => { },
        retryAllFailedUploads: async () => { },
        clearFailedUploads,
    }
}


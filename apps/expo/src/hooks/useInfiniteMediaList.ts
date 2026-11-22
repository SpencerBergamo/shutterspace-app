import { api } from "@shutterspace/backend/convex/_generated/api";
import { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import { usePaginatedQuery } from "convex/react";
import { useCallback, useMemo, useRef } from "react";
import { PendingUpload, useMediaStore } from "../store/useMediaStore";
import { ValidatedAsset } from "../utils/mediaHelper";
import { uploadAssetFromPicker, useMediaUpload } from "./use-media-upload";
import { DisplayMedia } from "./useMedia";

interface UseInfiniteMediaListProps {
   albumId: Id<'albums'>;
   initialNumItems?: number;
}

interface UseInfiniteMediaListResult {
   media: DisplayMedia[] | undefined;
   loadMore: (numItems: number) => void;
   status: "LoadingFirstPage" | "CanLoadMore" | "LoadingMore" | "Exhausted";
   pendingMedia: PendingUpload[];
   uploadMedia: (assets: ValidatedAsset[]) => Promise<void>;
   removePendingMedia: (assetId: string) => void;
   retryPendingMedia: (assetId: string) => Promise<void>;
   retryAllFailedUploads: () => Promise<void>;
   clearFailedUploads: () => void;
}

export const useInfiniteMediaList = ({
   albumId,
   initialNumItems = 10,
}: UseInfiniteMediaListProps): UseInfiniteMediaListResult => {
   const { enqueue } = useMediaUpload();

   const { results: paginatedMedia, loadMore, status } = usePaginatedQuery(
      api.media.paginateMedia,
      { albumId },
      { initialNumItems: 10 }
   );

   // Pending uploads store for this album
   const pendingUploads = useMediaStore(state => state.pendingUploads);
   const emptyArray = useRef<PendingUpload[]>([]).current;
   const pendingMedia = useMemo(() => {
      const uploads = Object.values(pendingUploads).filter(p => p.albumId === albumId);
      return uploads.length > 0 ? uploads : emptyArray;
   }, [pendingUploads, albumId, emptyArray]);

   // media store actions
   const {
      removePendingMedia,
      clearFailedUploads,
   } = useMediaStore.getState();

   const media = useMemo(() => {
      if (paginatedMedia === undefined || paginatedMedia.length === 0) return pendingMedia;

      return [
         ...pendingMedia,
         ...(paginatedMedia ?? []),
      ] as DisplayMedia[];
   }, [paginatedMedia, pendingMedia]);

   const uploadMedia = useCallback(
      async (assets: ValidatedAsset[]) => {
         // Queued: uploads run in the background and retry on network failures (see useMediaStore).
         for (const asset of assets) enqueue(albumId, uploadAssetFromPicker(asset));
      },
      [albumId, enqueue],
   );

   return {
      media,
      loadMore,
      status,
      pendingMedia,
      uploadMedia,
      removePendingMedia,
      retryPendingMedia: async (id) => { },
      retryAllFailedUploads: async () => { },
      clearFailedUploads,
   }
}
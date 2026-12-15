import {
  invalidateDeliveryEntry,
  mediaFullKey,
  mediaThumbnailKey,
  videoPlaybackKey,
} from "@/src/lib/mediaDeliveryCache";
import type { UploadAsset } from "@/src/lib/uploads/types";
import {
  dismissFailedUploads,
  enqueueUpload,
  retryFailedUploads,
} from "@/src/lib/uploads/upload-queue";
import type { ValidatedAsset } from "@/src/utils/mediaHelper";
import { api } from "@shutterspace/backend/convex/_generated/api";
import type { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import type { Media } from "@shutterspace/backend/types/Media";
import { useAction } from "convex/react";
import { useCallback, useMemo } from "react";

export type { UploadAsset };

export interface EnqueueOptions {
  /** Shown in upload status UI ("Saving to …"). */
  albumTitle?: string;
  /** Delete the local file once committed (e.g. camera captures in the cache dir). */
  deleteFileOnSuccess?: boolean;
  /** Simulator: fake the network round trip (no real file). */
  simulated?: boolean;
}

/**
 * Single entry point for changing an album's media. Reads live in `useInfiniteMediaList`.
 *
 * Every function takes the album explicitly, so one instance serves screens bound to an
 * album (the gallery) and screens that pick a destination per action (the camera).
 *
 * Uploads run through the persistent queue (`src/lib/uploads/upload-queue.ts`):
 * images → Cloudflare R2, videos → Cloudflare Stream, with retries across network drops
 * and app restarts. In-flight state lives in `useMediaStore` and surfaces as
 * `useInfiniteMediaList(albumId).uploads`.
 */
export function useMediaUpload() {
  const deleteMediaAction = useAction(api.media.deleteMedia);

  /** Queue one prepared asset (camera captures, or anything already shaped as `UploadAsset`). */
  const enqueue = useCallback(
    (albumId: Id<"albums">, asset: UploadAsset, options?: EnqueueOptions) =>
      enqueueUpload(albumId, asset, options),
    [],
  );

  /** Queue image-picker assets (after `validateAssets`). */
  const uploadFromPicker = useCallback(
    (albumId: Id<"albums">, assets: ValidatedAsset[], options?: Omit<EnqueueOptions, "simulated">) => {
      for (const asset of assets) enqueueUpload(albumId, uploadAssetFromPicker(asset), options);
    },
    [],
  );

  /** Retry uploads that gave up (all, or specific `assetId`s). */
  const retry = useCallback((assetIds?: string[]) => retryFailedUploads(assetIds), []);

  /** Drop uploads that gave up (all, or specific `assetId`s). */
  const dismiss = useCallback((assetIds?: string[]) => dismissFailedUploads(assetIds), []);

  /**
   * Hard-deletes committed media (doc + R2 object / Stream video). The backend enforces
   * who may delete; realtime lists drop the item on their own once the doc is gone.
   */
  const deleteMedia = useCallback(
    async (media: Pick<Media, "_id" | "albumId">) => {
      await deleteMediaAction({ albumId: media.albumId, mediaId: media._id });
      // Signed URLs for a deleted object are dead weight in the cache.
      invalidateDeliveryEntry(mediaThumbnailKey(media._id), "media_thumbnail");
      invalidateDeliveryEntry(mediaFullKey(media._id), "media_full");
      invalidateDeliveryEntry(videoPlaybackKey(media._id), "video_playback");
    },
    [deleteMediaAction],
  );

  return useMemo(
    () => ({ enqueue, uploadFromPicker, retry, dismiss, deleteMedia }),
    [enqueue, uploadFromPicker, retry, dismiss, deleteMedia],
  );
}

/** Adapts an image-picker asset (after `validateAssets`) to the upload pipeline. */
export function uploadAssetFromPicker(asset: ValidatedAsset): UploadAsset {
  return {
    assetId: asset.assetId,
    uri: asset.uri,
    filename: asset.filename,
    extension: asset.extension,
    mimeType: asset.mimeType,
    type: asset.type,
    width: asset.width,
    height: asset.height,
    // expo-image-picker reports milliseconds, the app-wide unit for video duration.
    duration: asset.duration ?? undefined,
    size: asset.fileSize ?? asset.size,
    dateTaken: asset.exif?.DateTimeOriginal,
  };
}

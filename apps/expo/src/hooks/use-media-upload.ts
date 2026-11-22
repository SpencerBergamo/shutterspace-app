import {
  dismissFailedUploads,
  enqueueUpload,
  retryFailedUploads,
} from "@/src/lib/uploads/upload-queue";
import type { UploadAsset } from "@/src/lib/uploads/types";
import type { ValidatedAsset } from "@/src/utils/mediaHelper";

export type { UploadAsset };

/**
 * Album-agnostic upload API. Uploads go through the persistent queue
 * (`src/lib/uploads/upload-queue.ts`): R2 for images, Cloudflare Stream for videos,
 * with automatic retries across network drops and app restarts. Progress is in `useMediaStore`.
 */
export function useMediaUpload() {
  return {
    enqueue: enqueueUpload,
    retryFailed: retryFailedUploads,
    dismissFailed: dismissFailedUploads,
  };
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
    // Passed through unchanged from the previous picker upload code.
    duration: asset.duration ?? undefined,
    size: asset.fileSize ?? asset.size,
    dateTaken: asset.exif?.DateTimeOriginal,
  };
}

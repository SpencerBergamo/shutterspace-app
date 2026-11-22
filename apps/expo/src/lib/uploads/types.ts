import type { MediaIdentifier } from "@shutterspace/backend/types/Media";

/** Everything needed to upload one file to an album, independent of where it came from. */
export interface UploadAsset {
  /** Stable client id: the pending-uploads store key, and the backend's idempotency key. */
  assetId: string;
  uri: string;
  /** Base name without extension. */
  filename: string;
  extension: string;
  mimeType: string;
  type: "image" | "video";
  /** Required for images (stored on the identifier). */
  width?: number;
  height?: number;
  /** Video length in milliseconds (the app-wide unit; see `formatVideoDuration`). */
  duration?: number;
  /** Bytes; used for the storage quota check. */
  size?: number;
  /** EXIF `DateTimeOriginal` or ISO string; the backend normalizes it to epoch ms. */
  dateTaken?: string;
}

/**
 * Pipeline checkpoint, persisted so a retry (or an app restart) resumes where it stopped:
 * - `prepare`: get a signed upload target from the backend
 * - `upload`:  send the file to R2 (image) or Cloudflare Stream (video)
 * - `commit`:  create the `media` row
 */
export type UploadStage = "prepare" | "upload" | "commit";

/** Signed destination from the backend; reused across retries until it expires or is rejected. */
export type UploadTarget =
  | {
      kind: "r2";
      url: string;
      imageId: string;
      /** Content-Type the URL was signed for; the PUT must send exactly this. */
      contentType: string;
      expiresAt: number;
    }
  | { kind: "stream"; url: string; uid: string; expiresAt: number };

export type { MediaIdentifier };

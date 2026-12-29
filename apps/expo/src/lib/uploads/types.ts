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
  /** Bytes; checked against the per-file cap and counted toward usage. */
  size?: number;
  /** EXIF `DateTimeOriginal` or ISO string; the backend normalizes it to epoch ms. */
  dateTaken?: string;
}

/**
 * Pipeline checkpoint, persisted so a retry (or an app restart) resumes where it stopped:
 * - `prepare`: get a signed upload target from the backend
 * - `upload`:  send the file to R2
 * - `thumbnail`: images only; make a 1200px JPEG and PUT it next to the original
 *   (best effort: a failure here commits without one, see `ThumbnailState`)
 * - `commit`:  images only; create the `media` row (the server does it for videos)
 */
export type UploadStage = "prepare" | "upload" | "thumbnail" | "commit";

/**
 * Checkpointed progress of the grid-thumbnail step, so a retry or restart reuses
 * what's already done: the generated file (if it's still on disk), the signed URL
 * (until it expires), and the uploaded result.
 */
export interface ThumbnailState {
  /** Local JPEG written by expo-image-manipulator (cache dir; may be purged by the OS). */
  uri?: string;
  /** Exact byte size of `uri`; the PUT URL is signed for it. */
  size?: number;
  /** Long-edge limit `uri` was made at; absent if an older app build made it. */
  maxEdge?: number;
  target?: { url: string; thumbId: string; contentType: string; expiresAt: number };
  /** Set once the PUT succeeded; `createMedia` gets this. */
  uploaded?: { thumbId: string; size: number; maxEdge?: number };
  /** Gave up on the thumbnail; the media commits without one (grid falls back to the original). */
  skipped?: boolean;
  /** Failed attempts of this step alone (it has a smaller budget than the job). */
  attempts?: number;
}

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
  /** Video sent in parts; the server keeps track of them under `uploadId`. */
  | { kind: "parts"; uploadId: string };

export type { MediaIdentifier };

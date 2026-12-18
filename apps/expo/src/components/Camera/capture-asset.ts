import type { UploadAsset } from "@/src/hooks/media/use-media-upload";
import { EXTENSION_TO_MIME, MAX_SIZE } from "@/src/utils/mediaHelper";
import * as Crypto from "expo-crypto";
import { File } from "expo-file-system";
import type { ReviewMedia } from "./capture-review";

/** Matches the backend's Cloudflare Stream direct-upload limit (`maxDurationSeconds`). */
export const MAX_VIDEO_SECONDS = 60;

export function deleteCachedFile(uri: string) {
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch (error) {
    console.warn("[camera] failed to delete cached capture", error);
  }
}

/** Builds the upload payload for a reviewed capture, or returns an error message. */
export function buildUploadAsset(media: ReviewMedia, isMock: boolean): UploadAsset | string {
  const name = media.uri.split("/").pop() ?? "";
  const dot = name.lastIndexOf(".");
  const extension = (dot >= 0 ? name.slice(dot + 1) : media.type === "photo" ? "jpg" : "mov").toLowerCase();
  const filename = dot >= 0 ? name.slice(0, dot) : name;
  const mimeType =
    EXTENSION_TO_MIME[extension] ?? (media.type === "photo" ? "image/jpeg" : "video/quicktime");
  const kind = media.type === "photo" ? "image" : "video";

  let size: number | undefined;
  if (!isMock) {
    const file = new File(media.uri);
    if (!file.exists) return "The capture is no longer on this device.";
    size = file.size ?? undefined;
    if (size && size > MAX_SIZE[kind]) {
      return `This ${kind} is too large to upload (max ${Math.round(MAX_SIZE[kind] / 1e6)} MB).`;
    }
  }

  return {
    assetId: Crypto.randomUUID(),
    uri: media.uri,
    filename: filename || `capture-${media.capturedAt}`,
    extension,
    mimeType,
    type: kind,
    width: media.width,
    height: media.height,
    duration: media.durationMs,
    size,
    dateTaken: new Date(media.capturedAt).toISOString(),
  };
}

export function formatDuration(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

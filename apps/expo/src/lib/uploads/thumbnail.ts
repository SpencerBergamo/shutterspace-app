import { File } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";

/**
 * Grid thumbnails (#11): a ~400px JPEG uploaded next to each original so gallery
 * tiles (~130pt, ~400px at 3x) don't download multi-megabyte originals.
 */

/** Long edge of the generated thumbnail, in pixels. */
export const THUMBNAIL_LONG_EDGE = 400;
/** JPEG quality (0–1). */
export const THUMBNAIL_QUALITY = 0.7;

/**
 * Resize that puts the long edge at `THUMBNAIL_LONG_EDGE`, preserving aspect ratio.
 * `null` when the image is already that small (re-encode only, never upscale).
 * Unknown dimensions fall back to constraining the width.
 */
export function thumbnailResize(
  width?: number,
  height?: number,
): { width: number } | { height: number } | null {
  if (!width || !height) return { width: THUMBNAIL_LONG_EDGE };
  if (Math.max(width, height) <= THUMBNAIL_LONG_EDGE) return null;
  return width >= height ? { width: THUMBNAIL_LONG_EDGE } : { height: THUMBNAIL_LONG_EDGE };
}

/** Writes a thumbnail of `sourceUri` to the cache directory and returns its exact size. */
export async function generateThumbnail(
  sourceUri: string,
  width?: number,
  height?: number,
): Promise<{ uri: string; size: number }> {
  const context = ImageManipulator.manipulate(sourceUri);
  try {
    const resize = thumbnailResize(width, height);
    if (resize) context.resize(resize);
    const image = await context.renderAsync();
    try {
      const { uri } = await image.saveAsync({ format: SaveFormat.JPEG, compress: THUMBNAIL_QUALITY });
      const size = new File(uri).size;
      if (!size) throw new Error("Thumbnail file is empty");
      return { uri, size };
    } finally {
      image.release();
    }
  } finally {
    context.release();
  }
}

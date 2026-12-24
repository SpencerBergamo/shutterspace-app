import { File } from "expo-file-system";
import { ImageManipulator, SaveFormat, type ImageRef } from "expo-image-manipulator";

/**
 * Thumbnails (#11, #56): a 1200px JPEG uploaded next to each original. The grid and
 * the full-screen viewer share it, so opening a photo needs no second download and
 * the multi-megabyte original is only fetched to save it.
 */

/** Long edge of the generated thumbnail, in pixels. */
export const THUMBNAIL_LONG_EDGE = 1200;
/** JPEG quality (0–1). */
export const THUMBNAIL_QUALITY = 0.7;

/**
 * Resize that puts the long edge at `THUMBNAIL_LONG_EDGE`, preserving aspect ratio.
 * `null` when the image is already that small (re-encode only, never upscale).
 *
 * Pass the decoded image's dimensions, not the picker's: for EXIF-rotated photos
 * (common on Android) the asset metadata can report pre-rotation width/height,
 * which would constrain the wrong edge.
 */
export function thumbnailResize(
  width: number,
  height: number,
): { width: number } | { height: number } | null {
  if (Math.max(width, height) <= THUMBNAIL_LONG_EDGE) return null;
  return width >= height ? { width: THUMBNAIL_LONG_EDGE } : { height: THUMBNAIL_LONG_EDGE };
}

/**
 * Writes a thumbnail of `sourceUri` to the cache directory and returns its exact size.
 *
 * The source is decoded first (both platforms apply EXIF orientation while loading:
 * iOS via ImageFixOrientationTransformer, Android via Expo's image loader), and the
 * resize is chosen from that upright image so the long edge is never over `THUMBNAIL_LONG_EDGE`.
 */
export async function generateThumbnail(sourceUri: string): Promise<{ uri: string; size: number }> {
  const decodeContext = ImageManipulator.manipulate(sourceUri);
  try {
    const decoded = await decodeContext.renderAsync();
    try {
      const resize = thumbnailResize(decoded.width, decoded.height);
      if (!resize) return await saveJpeg(decoded);

      const resizeContext = ImageManipulator.manipulate(decoded).resize(resize);
      try {
        const resized = await resizeContext.renderAsync();
        try {
          return await saveJpeg(resized);
        } finally {
          resized.release();
        }
      } finally {
        resizeContext.release();
      }
    } finally {
      decoded.release();
    }
  } finally {
    decodeContext.release();
  }
}

async function saveJpeg(image: ImageRef): Promise<{ uri: string; size: number }> {
  const { uri } = await image.saveAsync({ format: SaveFormat.JPEG, compress: THUMBNAIL_QUALITY });
  const size = new File(uri).size;
  if (!size) throw new Error("Thumbnail file is empty");
  return { uri, size };
}

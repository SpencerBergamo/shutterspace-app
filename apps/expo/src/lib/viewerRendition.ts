import type { MediaDeliveryVariant } from "@/src/lib/mediaDeliveryCache";
import type { Media } from "@shutterspace/backend/types/Media";

/**
 * Thumbnails were ~400px (usually 20-80 KB) before they grew to 1200px (usually
 * 150-300 KB), and older app builds still upload the small ones. Rows store the
 * thumbnail's bytes, not its dimensions, so size tells them apart. A very simple
 * 1200px image can fall under this; the viewer then just loads the original.
 */
export const MIN_VIEWER_THUMBNAIL_BYTES = 120_000;

export interface ViewerRendition {
    /** What the full-screen viewer shows. */
    variant: MediaDeliveryVariant;
    /** Paint the grid thumbnail first, while `variant` loads. */
    previewWithThumbnail: boolean;
}

/**
 * Which rendition the viewer shows. Photos reuse the grid's file, already on disk,
 * unless it's a small legacy thumbnail: those preview it and then load the original.
 * Rows with no thumbnail at all get the original in the grid too, so they also reuse it.
 */
export function viewerRendition(
    media: Pick<Media, "identifier" | "thumbId" | "thumbSize">,
): ViewerRendition {
    if (media.identifier.type === "video") return { variant: "viewer", previewWithThumbnail: false };
    if (!media.thumbId || (media.thumbSize ?? 0) >= MIN_VIEWER_THUMBNAIL_BYTES) {
        return { variant: "grid", previewWithThumbnail: false };
    }
    return { variant: "viewer", previewWithThumbnail: true };
}

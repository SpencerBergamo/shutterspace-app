import type { MediaDeliveryVariant } from "@/src/lib/mediaDeliveryCache";
import type { Media } from "@shutterspace/backend/types/Media";

/** Smallest `thumbMaxEdge` that's sharp enough full screen. Older app builds made ~400px ones and don't set it. */
export const MIN_VIEWER_THUMBNAIL_EDGE = 1200;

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
    media: Pick<Media, "identifier" | "thumbId" | "thumbMaxEdge">,
): ViewerRendition {
    if (media.identifier.type === "video") return { variant: "viewer", previewWithThumbnail: false };
    if (!media.thumbId || (media.thumbMaxEdge ?? 0) >= MIN_VIEWER_THUMBNAIL_EDGE) {
        return { variant: "grid", previewWithThumbnail: false };
    }
    return { variant: "viewer", previewWithThumbnail: true };
}

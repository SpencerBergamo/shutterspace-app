import { useAppTheme } from "@/src/context/AppThemeContext";
import useMediaDelivery from "@/src/hooks/media/use-media-delivery";
import { formatVideoDuration } from "@/src/utils/formatters";
import { FailedVideoTile } from "./failed-video-tile";
import { GalleryVideoBadge } from "./gallery-video-badge";
import { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import { Media } from "@shutterspace/backend/types/Media";
import { Image } from "expo-image";
import { Link } from "expo-router";
import { useRecyclingState } from "@shopify/flash-list";
import { memo } from "react";
import {
    ActivityIndicator,
    Pressable,
    StyleSheet,
    View,
} from "react-native";

interface GalleryTileProps {
    media: Media;
    albumId: Id<"albums">;
}

function GalleryTileComponent({ media, albumId }: GalleryTileProps) {
    const { colors } = useAppTheme();
    // Reset when FlashList recycles this tile for another item.
    const [imageError, setImageError] = useRecyclingState(false, [media._id]);

    const isReady = media.status === "ready";
    const isPending = media.status === "pending";
    const isError = media.status === "error" || imageError;
    const isVideo = media.identifier.type === "video";
    const duration = media.identifier.type === "video" ? media.identifier.duration : null;

    const { requesting, thumbnail: uri, imageCacheKey, handleImageError } = useMediaDelivery({
        media: isReady && !isError ? media : undefined,
    });

    if (isVideo && media.status === "error") return <FailedVideoTile key={media._id} media={media} />;

    if (isError) {
        return (
            <View testID="gallery-tile-error" style={[styles.container, { backgroundColor: colors.placeholder }]}>
                <Image
                    source="sf:exclamationmark.circle"
                    style={styles.errorIcon}
                    tintColor={colors.danger}
                />
            </View>
        );
    }

    const showSpinner = isPending || (requesting && !uri);
    // Prefer stable disk-cache paint: no fade when we already have a URI.
    const transition = uri ? 0 : 100;

    const content = (
        <View testID="gallery-tile" style={[styles.container, { backgroundColor: colors.placeholder }]}>
            {uri ? (
                <Image
                    source={{ uri, cacheKey: imageCacheKey }}
                    transition={transition}
                    style={styles.image}
                    contentFit="cover"
                    // iOS: decode at tile size on a background thread. Rows without a thumbnail
                    // serve the full original, which expo-image would otherwise shrink on the main thread.
                    enforceEarlyResizing
                    cachePolicy="memory-disk"
                    recyclingKey={media._id}
                    onError={() => {
                        setImageError(true);
                        void handleImageError();
                    }}
                />
            ) : showSpinner ? (
                <ActivityIndicator size="small" color={colors.caption} />
            ) : null}

            {/* Also while Stream is still processing, so a video never reads as a photo. */}
            {isVideo ? <GalleryVideoBadge durationMs={duration} /> : null}
        </View>
    );

    if (!isReady || showSpinner) {
        return content;
    }

    return (
        <Link href={`/album/${albumId}/media/${media._id}`} asChild>
            <Pressable
                style={styles.container}
                accessibilityRole="button"
                accessibilityLabel={
                    isVideo
                        ? duration ? `Video, ${formatVideoDuration(duration)}` : "Video"
                        : "Photo"
                }
            >
                {content}
            </Pressable>
        </Link>
    );
}

/**
 * Convex re-sends a whole page when any row in it changes, as new objects. Compare
 * only what the tile shows, so one row's update doesn't re-render the page's tiles.
 */
export function sameGalleryTileProps(a: GalleryTileProps, b: GalleryTileProps): boolean {
    if (a.albumId !== b.albumId) return false;
    const x = a.media;
    const y = b.media;
    if (x === y) return true;
    return (
        x._id === y._id &&
        x.status === y.status &&
        x.errorCode === y.errorCode &&
        x.thumbId === y.thumbId &&
        x.identifier.type === y.identifier.type &&
        (x.identifier.type === "video" ? x.identifier.duration : undefined) ===
            (y.identifier.type === "video" ? y.identifier.duration : undefined)
    );
}

export const GalleryTile = memo(GalleryTileComponent, sameGalleryTileProps);

const styles = StyleSheet.create({
    container: {
        width: "100%",
        height: "100%",
        justifyContent: "center",
        alignItems: "center",
        overflow: "hidden",
    },
    image: {
        width: "100%",
        height: "100%",
    },
    errorIcon: {
        width: 24,
        height: 24,
    },
});

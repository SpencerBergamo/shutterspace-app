import PlatformIcon from "@/src/components/PlatformIcon/platform-icon";
import { formatVideoDuration } from "@/src/utils/formatters";
import { StyleSheet, Text, View } from "react-native";

interface GalleryVideoBadgeProps {
    /** Milliseconds. Missing or 0 (an asset that didn't report one) falls back to a play icon. */
    durationMs?: number | null;
}

/** Bottom-right marker on a grid cell that holds a video: its length, or a play icon. */
export function GalleryVideoBadge({ durationMs }: GalleryVideoBadgeProps) {
    const hasDuration = durationMs != null && durationMs > 0;

    return (
        <View testID="gallery-video-badge" style={styles.badge} pointerEvents="none">
            {hasDuration ? (
                <Text style={styles.duration}>{formatVideoDuration(durationMs)}</Text>
            ) : (
                <View style={styles.icon}>
                    <PlatformIcon name="play" size={16} color="white" />
                </View>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    badge: {
        position: "absolute",
        bottom: 0,
        right: 0,
        padding: 8,
    },
    duration: {
        color: "white",
        fontSize: 12,
        fontWeight: "700",
        fontVariant: ["tabular-nums"],
        textShadowColor: "rgba(0,0,0,0.5)",
        textShadowOffset: { width: 0, height: 1 },
        textShadowRadius: 2,
    },
    icon: {
        shadowColor: "black",
        shadowOpacity: 0.5,
        shadowRadius: 2,
        shadowOffset: { width: 0, height: 1 },
    },
});

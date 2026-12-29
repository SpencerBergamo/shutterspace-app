import PlatformIcon from "@/src/components/PlatformIcon/platform-icon";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { useMediaUpload } from "@/src/hooks/media/use-media-upload";
import { videoFailureMessage } from "@/src/lib/videoFailure";
import { api } from "@shutterspace/backend/convex/_generated/api";
import type { Media } from "@shutterspace/backend/types/Media";
import { useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { useState } from "react";
import { ActivityIndicator, Alert, Pressable, StyleSheet } from "react-native";

/**
 * Grid cell for a video Stream couldn't process. Whoever may delete it (its uploader,
 * the Host, moderators) can tap to see why it failed and remove it.
 */
export function FailedVideoTile({ media }: { media: Media }) {
    const { colors } = useAppTheme();
    const { deleteMedia } = useMediaUpload();
    const details = useQuery(api.mediaDetails.getMediaDetails, { mediaId: media._id });
    const [deleting, setDeleting] = useState(false);
    const canDelete = details?.permissions.delete === true;

    const remove = async () => {
        setDeleting(true);
        try {
            await deleteMedia(media);
        } catch (error) {
            setDeleting(false);
            Alert.alert("Couldn't delete video", error instanceof ConvexError ? String(error.data) : "Please try again.");
        }
    };

    const handlePress = () => {
        Alert.alert("Video couldn't be added", videoFailureMessage(media), [
            { text: "Keep", style: "cancel" },
            { text: "Delete", style: "destructive", onPress: () => void remove() },
        ]);
    };

    return (
        <Pressable
            testID="gallery-tile-error"
            onPress={handlePress}
            disabled={!canDelete || deleting}
            accessibilityRole={canDelete ? "button" : undefined}
            accessibilityLabel={canDelete ? "Video failed. Tap for details" : "Video failed"}
            style={[styles.container, { backgroundColor: colors.placeholder }]}
        >
            {deleting ? (
                <ActivityIndicator size="small" color={colors.caption} />
            ) : (
                <PlatformIcon name="error" size={24} color={colors.danger} />
            )}
        </Pressable>
    );
}

const styles = StyleSheet.create({
    container: {
        width: "100%",
        height: "100%",
        justifyContent: "center",
        alignItems: "center",
        overflow: "hidden",
    },
});

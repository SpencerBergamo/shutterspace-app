import PlatformIcon from "@/src/components/PlatformIcon/platform-icon";
import { GlassPanel } from "@/src/components/home/glass-panel";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { formatDeletionDate } from "@/src/lib/albumDeletion";
import type { Album } from "@shutterspace/backend/types/Album";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

interface AlbumDeletionBannerProps {
    album: Album;
    isHost: boolean;
    onRestore: () => void;
}

/**
 * Floating notice on an album the Host deleted (ADR-0005): when it goes, and
 * what you can still do. The Host gets Restore; members are told to save photos.
 */
export function AlbumDeletionBanner({ album, isHost, onRestore }: AlbumDeletionBannerProps) {
    const { colors } = useAppTheme();
    const insets = useSafeAreaInsets();
    const date = formatDeletionDate(album);
    const title = date ? `This album will be deleted on ${date}.` : "This album is scheduled for deletion.";
    const detail = isHost
        ? "Members can still view and save their photos until then."
        : "Save any photos you want to keep before then. New uploads and comments are closed.";

    return (
        <View style={[styles.wrapper, { bottom: insets.bottom + 12 }]} pointerEvents="box-none">
            <GlassPanel style={styles.panel}>
                <View style={styles.row} accessible accessibilityRole="summary" accessibilityLabel={`${title} ${detail}`}>
                    <PlatformIcon name="delete" size={20} color={colors.danger} />
                    <View style={styles.text}>
                        <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
                        <Text style={[styles.detail, { color: colors.caption }]}>{detail}</Text>
                    </View>
                </View>
                {isHost ? (
                    <Pressable
                        testID="album-restore"
                        accessibilityRole="button"
                        accessibilityLabel="Restore album"
                        onPress={onRestore}
                        hitSlop={8}
                        style={({ pressed }) => [styles.restore, { backgroundColor: colors.primary }, pressed && { opacity: 0.7 }]}
                    >
                        <Text style={styles.restoreText}>Restore</Text>
                    </Pressable>
                ) : null}
            </GlassPanel>
        </View>
    );
}

const styles = StyleSheet.create({
    wrapper: {
        position: "absolute",
        left: 12,
        right: 12,
    },
    panel: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        padding: 14,
        borderRadius: 22,
        borderCurve: "continuous",
    },
    row: {
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
    },
    text: {
        flex: 1,
        gap: 2,
    },
    title: {
        fontSize: 15,
        fontWeight: "600",
    },
    detail: {
        fontSize: 13,
    },
    restore: {
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 999,
    },
    restoreText: {
        color: "#FFFFFF",
        fontSize: 15,
        fontWeight: "600",
    },
});

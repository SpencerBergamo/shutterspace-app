import { toolbarIcon } from "@/src/components/PlatformIcon/toolbar-icon";
import { AlbumErrorBoundary } from "@/src/components/albums/album-route";
import { AlbumCoverImage } from "@/src/components/albums/album-list-card";
import { errorMessage } from "@/src/components/media-viewer/use-media-actions";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { useUserAlbums } from "@/src/hooks/use-user-albums";
import { isAlbumReadOnly } from "@/src/lib/albumSort";
import { api } from "@shutterspace/backend/convex/_generated/api";
import type { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import type { Album } from "@shutterspace/backend/types/Album";
import { useAction } from "convex/react";
import * as Haptics from "expo-haptics";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, Text, View } from "react-native";

export { AlbumErrorBoundary as ErrorBoundary };

/** Opened from the media viewer's ••• → Move to Album (the uploader's own media only). */
export default function MoveMediaScreen() {
    const { colors } = useAppTheme();
    const params = useLocalSearchParams<{ id: string; mediaId: string }>();
    const albumId = params.id as Id<"albums">;
    const mediaId = params.mediaId as Id<"media">;
    const { albums, status, loadMore } = useUserAlbums();
    const moveMedia = useAction(api.media.moveMedia);
    const [movingTo, setMovingTo] = useState<Id<"albums"> | null>(null);

    // Only albums that take uploads, other than the one it's in.
    const targets = useMemo(
        () => albums.filter((album) => album._id !== albumId && !isAlbumReadOnly(album)),
        [albums, albumId],
    );

    const move = (album: Album) => {
        Alert.alert(`Move to “${album.title}”?`, "Its comments and reactions move with it.", [
            { text: "Cancel", style: "cancel" },
            {
                text: "Move",
                onPress: async () => {
                    setMovingTo(album._id);
                    try {
                        await moveMedia({ mediaId, targetAlbumId: album._id });
                        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                        // The viewer notices the item left and steps to its neighbor.
                        router.back();
                    } catch (error) {
                        Alert.alert("Couldn't move", errorMessage(error));
                        setMovingTo(null);
                    }
                },
            },
        ]);
    };

    return (
        <>
            <Stack.Toolbar placement="left">
                <Stack.Toolbar.Button icon={toolbarIcon("close")} accessibilityLabel="Close" onPress={() => router.back()} />
            </Stack.Toolbar>
            <FlatList
                testID="move-album-list"
                data={targets}
                keyExtractor={(album) => album._id}
                style={{ backgroundColor: colors.background }}
                contentInsetAdjustmentBehavior="automatic"
                contentContainerStyle={targets.length === 0 ? styles.emptyContainer : styles.list}
                onEndReached={() => {
                    if (status === "CanLoadMore") loadMore();
                }}
                renderItem={({ item }) => (
                    <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Move to ${item.title}`}
                        disabled={movingTo !== null}
                        onPress={() => move(item)}
                    >
                        {({ pressed }) => (
                            <View style={[styles.row, { backgroundColor: pressed ? colors.grey2 : colors.surface }]}>
                                <View style={[styles.thumb, { backgroundColor: colors.grey2 }]}>
                                    <AlbumCoverImage album={item} iconSize={20} />
                                </View>
                                <Text numberOfLines={1} style={[styles.title, { color: colors.text }]}>
                                    {item.title}
                                </Text>
                                {movingTo === item._id ? <ActivityIndicator color={colors.caption} /> : null}
                            </View>
                        )}
                    </Pressable>
                )}
                ListEmptyComponent={
                    status === "LoadingFirstPage" ? (
                        <ActivityIndicator color={colors.caption} />
                    ) : (
                        <Text style={[styles.message, { color: colors.caption }]}>
                            You’re not in any other albums that accept uploads.
                        </Text>
                    )
                }
            />
        </>
    );
}

const styles = StyleSheet.create({
    list: {
        padding: 16,
        gap: 8,
    },
    emptyContainer: {
        flexGrow: 1,
        justifyContent: "center",
        padding: 32,
    },
    row: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        padding: 10,
        borderRadius: 14,
        borderCurve: "continuous",
    },
    thumb: {
        width: 48,
        height: 48,
        borderRadius: 10,
        borderCurve: "continuous",
        overflow: "hidden",
    },
    title: {
        flex: 1,
        fontSize: 16,
        fontWeight: "500",
    },
    message: {
        fontSize: 15,
        textAlign: "center",
    },
});

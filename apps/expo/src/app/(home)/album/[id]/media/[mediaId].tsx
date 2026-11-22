import { toolbarIcon } from "@/src/components/PlatformIcon/toolbar-icon";
import { GalleryViewer } from "@/src/components/gallery";
import { useAlbumGallery } from "@/src/context/AlbumGalleryContext";
import { useMediaUpload } from "@/src/hooks/media/use-media-upload";
import { api } from "@shutterspace/backend/convex/_generated/api";
import { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import { useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, StyleSheet, Text, View } from "react-native";

export default function AlbumMediaViewerScreen() {
    const { mediaId } = useLocalSearchParams<{ mediaId: string }>();
    const currentMediaId = mediaId as Id<"media">;
    const { albumId, album, media, loadMore, isLoading, status, prefetchDelivery } =
        useAlbumGallery();
    const { deleteMedia } = useMediaUpload();
    const role = useQuery(api.albumMembers.getMembership, { albumId });
    const profile = useQuery(api.profile.getUserProfile);
    /** Bumped after a delete so the pager remounts on the neighbor. */
    const [viewerKey, setViewerKey] = useState(0);

    const initialIndex = useMemo(() => {
        const index = media.findIndex((item) => item._id === currentMediaId);
        return index >= 0 ? index : 0;
    }, [media, currentMediaId]);

    useEffect(() => {
        if (media.length === 0) return;
        const neighborIds = media
            .slice(Math.max(0, initialIndex - 2), initialIndex + 3)
            .map((m) => m._id);
        void prefetchDelivery(neighborIds);
    }, [media, initialIndex, prefetchDelivery]);

    const handleIndexChange = useCallback(
        (index: number) => {
            const next = media[index];
            if (!next || next._id === currentMediaId) return;
            router.setParams({ mediaId: next._id });

            const neighborIds = media
                .slice(Math.max(0, index - 2), index + 3)
                .map((m) => m._id);
            void prefetchDelivery(neighborIds);
        },
        [media, currentMediaId, prefetchDelivery],
    );

    const current = media.find((item) => item._id === currentMediaId);
    const mediaReady = !!current;
    const notFound = !mediaReady && status === "Exhausted" && !isLoading;

    // Deep links (or a pager left open while the list reloads) can point past the loaded
    // pages: keep paging until the item turns up or the album is exhausted.
    useEffect(() => {
        if (!mediaReady && status === "CanLoadMore") loadMore();
    }, [mediaReady, status, loadMore]);

    // Mirrors the CONTEXT.md permission model: own media, or Host; Moderators may
    // moderate anything except the Host's content. The backend has the final say.
    const canDelete =
        !!current &&
        !!profile &&
        (current.createdBy === profile._id ||
            role === "host" ||
            (role === "moderator" && current.createdBy !== album?.hostId));
    const kindLabel = current?.identifier.type === "video" ? "Video" : "Photo";

    const handleDelete = useCallback(() => {
        if (!current) return;
        Alert.alert(`Delete ${kindLabel}?`, "This removes it from the album for everyone. This can't be undone.", [
            { text: "Cancel", style: "cancel" },
            {
                text: "Delete",
                style: "destructive",
                onPress: async () => {
                    // Move first: the doc is deleted before the action returns, so the realtime
                    // list drops the item mid-await. Land on the next item (else previous), or
                    // close the viewer if it was the only one.
                    const index = media.findIndex((item) => item._id === current._id);
                    const neighbor = media[index + 1] ?? media[index - 1];
                    if (neighbor) {
                        router.setParams({ mediaId: neighbor._id });
                        setViewerKey((key) => key + 1);
                    } else if (router.canGoBack()) {
                        router.back();
                    } else {
                        router.replace(`/album/${albumId}`);
                    }

                    try {
                        await deleteMedia(current);
                    } catch (error) {
                        const message =
                            error instanceof ConvexError ? String(error.data) : "Please try again.";
                        Alert.alert(`Couldn't delete ${kindLabel.toLowerCase()}`, message);
                    }
                },
            },
        ]);
    }, [current, kindLabel, media, deleteMedia, albumId]);

    return (
        <>
            <Stack.Screen
                options={{
                    headerTransparent: true,
                    headerShadowVisible: false,
                    headerTintColor: "#fff",
                    headerBackButtonMenuEnabled: false,
                    title: "",
                    contentStyle: { backgroundColor: "#000" },
                }}
            />
            <Stack.Toolbar placement="left">
                <Stack.Toolbar.Button
                    icon={toolbarIcon("close")}
                    onPress={() => {
                        if (router.canGoBack()) router.back();
                        else router.replace(`/album/${albumId}`);
                    }}
                />
            </Stack.Toolbar>
            <Stack.Toolbar placement="right">
                <Stack.Toolbar.Menu icon={toolbarIcon("more")}>
                    <Stack.Toolbar.MenuAction icon="square.and.arrow.up" onPress={() => { }}>
                        {`Share ${kindLabel}`}
                    </Stack.Toolbar.MenuAction>
                    <Stack.Toolbar.MenuAction
                        icon="trash"
                        destructive
                        hidden={!canDelete}
                        onPress={handleDelete}
                    >
                        {`Delete ${kindLabel}`}
                    </Stack.Toolbar.MenuAction>
                    <Stack.Toolbar.MenuAction icon="flag" onPress={() => { }}>
                        Flag Inappropriate
                    </Stack.Toolbar.MenuAction>
                </Stack.Toolbar.Menu>
            </Stack.Toolbar>

            {notFound ? (
                <View style={styles.center}>
                    <Text selectable style={styles.message}>
                        Media not found.
                    </Text>
                </View>
            ) : !mediaReady ? (
                <View style={styles.center}>
                    <ActivityIndicator size="large" color="#fff" />
                </View>
            ) : (
                <GalleryViewer
                    key={viewerKey}
                    media={media}
                    initialIndex={initialIndex}
                    onIndexChange={handleIndexChange}
                    onNearEnd={loadMore}
                />
            )}
        </>
    );
}

const styles = StyleSheet.create({
    center: {
        flex: 1,
        backgroundColor: "#000",
        justifyContent: "center",
        alignItems: "center",
        paddingHorizontal: 32,
    },
    message: {
        color: "#fff",
        fontSize: 16,
        textAlign: "center",
    },
});

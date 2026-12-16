import { toolbarIcon } from "@/src/components/PlatformIcon/toolbar-icon";
import { AlbumErrorBoundary, withAlbumGallery } from "@/src/components/albums/album-route";
import { GalleryViewer } from "@/src/components/gallery";
import { MediaSocialToolbar } from "@/src/components/media-social/media-social-toolbar";
import { useAlbumGallery } from "@/src/context/AlbumGalleryContext";
import { useMediaUpload } from "@/src/hooks/media/use-media-upload";
import { api } from "@shutterspace/backend/convex/_generated/api";
import { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import { useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, StyleSheet, Text, View } from "react-native";

export { AlbumErrorBoundary as ErrorBoundary };

export default withAlbumGallery(AlbumMediaViewerScreen);

function AlbumMediaViewerScreen() {
    const { mediaId } = useLocalSearchParams<{ mediaId: string }>();
    const currentMediaId = mediaId as Id<"media">;
    const { albumId, album, media, loadMore, prefetchDelivery } =
        useAlbumGallery();
    const { deleteMedia } = useMediaUpload();
    const role = useQuery(api.albumMembers.getMembership, { albumId });
    const profile = useQuery(api.profile.getUserProfile);
    /** Bumped after a delete so the pager remounts on the neighbor. */
    const [viewerKey, setViewerKey] = useState(0);

    const listIndex = useMemo(
        () => media.findIndex((item) => item._id === currentMediaId),
        [media, currentMediaId],
    );
    const inList = listIndex >= 0;

    // Deep links can point past the loaded pages. Fetch that one item directly instead
    // of paging through the album; the swipeable list takes over once it shows up there.
    const directMedia = useQuery(
        api.media.getMediaById,
        inList ? "skip" : { albumId, mediaId: currentMediaId },
    );
    const singleMedia = useMemo(() => (directMedia ? [directMedia] : null), [directMedia]);

    useEffect(() => {
        if (inList) {
            const neighborIds = media
                .slice(Math.max(0, listIndex - 2), listIndex + 3)
                .map((m) => m._id);
            void prefetchDelivery(neighborIds);
        } else if (directMedia) {
            void prefetchDelivery([directMedia._id]);
        }
    }, [media, inList, listIndex, directMedia, prefetchDelivery]);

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

    const current = inList ? media[listIndex] : (directMedia ?? undefined);
    const mediaReady = !!current;
    const notFound = !inList && directMedia === null;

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
                    // A directly fetched item (not in the loaded pages) has no known neighbor.
                    const index = media.findIndex((item) => item._id === current._id);
                    const neighbor = index >= 0 ? (media[index + 1] ?? media[index - 1]) : undefined;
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
            {current ? <MediaSocialToolbar albumId={albumId} mediaId={current._id} /> : null}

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
            ) : inList ? (
                <GalleryViewer
                    key={`list:${viewerKey}`}
                    media={media}
                    initialIndex={listIndex}
                    onIndexChange={handleIndexChange}
                    onNearEnd={loadMore}
                />
            ) : singleMedia ? (
                // Indexes here are into `singleMedia`, not `media`: no index callbacks.
                <GalleryViewer key={`single:${viewerKey}`} media={singleMedia} initialIndex={0} />
            ) : null}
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

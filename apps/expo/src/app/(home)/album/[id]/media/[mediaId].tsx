import { AlbumErrorBoundary, withAlbumGallery } from "@/src/components/albums/album-route";
import { GalleryViewer } from "@/src/components/gallery";
import { CommentsSheet } from "@/src/components/media-social/comments-sheet";
import { MediaViewerOverlay } from "@/src/components/media-viewer/media-viewer-overlay";
import { errorMessage } from "@/src/components/media-viewer/use-media-actions";
import { useViewerChrome, ViewerChromeProvider } from "@/src/components/media-viewer/viewer-chrome";
import { useAlbumGallery } from "@/src/context/AlbumGalleryContext";
import { useMediaUpload } from "@/src/hooks/media/use-media-upload";
import { isAlbumReadOnly } from "@/src/lib/albumSort";
import { api } from "@shutterspace/backend/convex/_generated/api";
import { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import { useQuery } from "convex/react";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, StyleSheet, Text, View } from "react-native";

export { AlbumErrorBoundary as ErrorBoundary };

export default withAlbumGallery(AlbumMediaViewerScreen);

function AlbumMediaViewerScreen() {
    return (
        <ViewerChromeProvider>
            <AlbumMediaViewer />
        </ViewerChromeProvider>
    );
}

function AlbumMediaViewer() {
    // `comments=1` (from an inbox comment or reply) opens with the comments sheet up.
    const { mediaId, comments } = useLocalSearchParams<{ mediaId: string; comments?: string }>();
    const currentMediaId = mediaId as Id<"media">;
    const { albumId, album, media, loadMore, prefetchDelivery } = useAlbumGallery();
    const { deleteMedia } = useMediaUpload();
    const setVideoPlaying = useViewerChrome()?.setVideoPlaying;
    /** Bumped when the pager must remount on a different item (after a delete or move). */
    const [viewerKey, setViewerKey] = useState(0);
    const [commentsOpen, setCommentsOpen] = useState(comments === "1");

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

    const current = inList ? media[listIndex] : (directMedia ?? undefined);
    const details = useQuery(api.mediaDetails.getMediaDetails, current ? { mediaId: current._id } : "skip");
    const notFound = !inList && directMedia === null;
    const kindLabel = current?.identifier.type === "video" ? "Video" : "Photo";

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

    // A newly shown item isn't playing yet; a video reports once it starts.
    useEffect(() => {
        setVideoPlaying?.(false);
    }, [currentMediaId, setVideoPlaying]);

    const close = useCallback(() => {
        if (router.canGoBack()) router.back();
        else router.replace(`/album/${albumId}`);
    }, [albumId]);

    // The item on screen can leave the album under us (moved from the Move sheet,
    // or deleted by a moderator). Land where it was instead of showing "not found".
    const lastIndexRef = useRef(listIndex);
    useEffect(() => {
        if (inList) {
            lastIndexRef.current = listIndex;
            return;
        }
        if (directMedia !== null || lastIndexRef.current < 0) return;
        const neighbor = media[Math.min(lastIndexRef.current, media.length - 1)];
        lastIndexRef.current = -1;
        if (neighbor) {
            router.setParams({ mediaId: neighbor._id });
            setViewerKey((key) => key + 1);
        } else {
            close();
        }
    }, [inList, listIndex, directMedia, media, close]);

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
                    lastIndexRef.current = -1;
                    if (neighbor) {
                        router.setParams({ mediaId: neighbor._id });
                        setViewerKey((key) => key + 1);
                    } else {
                        close();
                    }

                    try {
                        await deleteMedia(current);
                    } catch (error) {
                        Alert.alert(`Couldn't delete ${kindLabel.toLowerCase()}`, errorMessage(error));
                    }
                },
            },
        ]);
    }, [current, kindLabel, media, deleteMedia, close]);

    return (
        <View style={styles.root}>
            {/* The overlay draws its own top bar so it can fade with the rest of the chrome. */}
            <Stack.Screen options={{ headerShown: false, contentStyle: { backgroundColor: "#000" } }} />

            {notFound ? (
                <View style={styles.center}>
                    <Text selectable style={styles.message}>
                        Media not found.
                    </Text>
                </View>
            ) : !current ? (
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

            <MediaViewerOverlay
                albumId={albumId}
                media={current}
                details={details}
                albumReadOnly={album ? isAlbumReadOnly(album) : false}
                onClose={close}
                onDelete={handleDelete}
                onOpenComments={() => setCommentsOpen(true)}
            />
            <CommentsSheet
                mediaId={current?._id}
                open={commentsOpen}
                onClose={() => setCommentsOpen(false)}
                canComment={details?.permissions.interact ?? true}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    root: {
        flex: 1,
        backgroundColor: "#000",
    },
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

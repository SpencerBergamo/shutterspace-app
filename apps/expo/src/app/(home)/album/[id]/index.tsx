import { toolbarIcon } from "@/src/components/PlatformIcon/toolbar-icon";
import { AlbumDeletionBanner } from "@/src/components/albums/album-deletion-banner";
import { AlbumErrorBoundary, withAlbumGallery } from "@/src/components/albums/album-route";
import { useAlbumActions } from "@/src/components/albums/use-album-actions";
import { GalleryGrid } from "@/src/components/gallery/gallery-grid";
import { useAlbumGallery } from "@/src/context/AlbumGalleryContext";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { api } from "@shutterspace/backend/convex/_generated/api";
import { useQuery } from "convex/react";
import { router, Stack } from "expo-router";
import { ActivityIndicator, ScrollView, Text, View } from "react-native";

export { AlbumErrorBoundary as ErrorBoundary };

export default withAlbumGallery(AlbumDetailScreen);

function AlbumDetailScreen() {
    const { colors } = useAppTheme();
    const { albumId, album, items, status, loadMore } = useAlbumGallery();
    const role = useQuery(api.albumMembers.getMembership, { albumId });
    const actions = useAlbumActions(album, role);

    if (album === undefined) {
        return (
            <>
                <Stack.Screen options={{ headerLargeTitleEnabled: false }} />
                <View style={{
                    flex: 1,
                    justifyContent: "center",
                    alignItems: "center",
                    backgroundColor: colors.background,
                }}>
                    <ActivityIndicator size="large" color={colors.text} />
                </View>
            </>
        );
    }

    if (album === null) {
        return (
            <>
                <Stack.Screen options={{ headerLargeTitleEnabled: false, title: "Album" }} />
                <ScrollView
                    contentInsetAdjustmentBehavior="automatic"
                    contentContainerStyle={{
                        flex: 1,
                        justifyContent: "center",
                        alignItems: "center",
                        paddingHorizontal: 32,
                    }}
                    style={{ flex: 1, backgroundColor: colors.background }}
                >
                    <Text selectable style={{ fontSize: 16, color: colors.caption, textAlign: "center" }}>
                        Album not found or you do not have access.
                    </Text>
                </ScrollView>
            </>
        );
    }

    return (
        <>
            <Stack.Screen
                options={{
                    title: album.title,
                    headerTransparent: true,
                    headerShadowVisible: false,
                }}
            />

            <Stack.Toolbar placement="right">
                <Stack.Toolbar.Menu icon={toolbarIcon("filter")} inline title="Sort By">
                    <Stack.Toolbar.MenuAction icon="camera" onPress={() => { }}>
                        Captured
                    </Stack.Toolbar.MenuAction>
                    <Stack.Toolbar.MenuAction icon="clock" onPress={() => { }}>
                        Added
                    </Stack.Toolbar.MenuAction>
                </Stack.Toolbar.Menu>

                <Stack.Toolbar.Menu icon={toolbarIcon("more")}>
                    <Stack.Toolbar.MenuAction
                        icon="square.and.pencil"
                        hidden={actions.pendingDeletion}
                        onPress={() => router.push(`/(home)/album/${albumId}/settings`)}
                    >
                        Edit Album
                    </Stack.Toolbar.MenuAction>

                    {/* ADR-0005: the Host deletes or restores; members manage their own data. */}
                    <Stack.Toolbar.Menu inline>
                        <Stack.Toolbar.MenuAction
                            icon="arrow.uturn.backward"
                            hidden={!actions.isHost || !actions.pendingDeletion}
                            onPress={actions.restore}
                        >
                            Restore Album
                        </Stack.Toolbar.MenuAction>
                        <Stack.Toolbar.MenuAction
                            icon="trash"
                            destructive
                            hidden={!actions.isHost || actions.pendingDeletion}
                            onPress={actions.confirmDeleteAlbum}
                        >
                            Delete Album
                        </Stack.Toolbar.MenuAction>
                        <Stack.Toolbar.MenuAction
                            icon="trash"
                            destructive
                            hidden={!actions.isMember}
                            onPress={actions.confirmDeleteMyData}
                        >
                            Delete My Data
                        </Stack.Toolbar.MenuAction>
                        <Stack.Toolbar.MenuAction
                            icon="rectangle.portrait.and.arrow.right"
                            destructive
                            hidden={!actions.isMember}
                            onPress={actions.confirmLeave}
                        >
                            Leave Album
                        </Stack.Toolbar.MenuAction>
                    </Stack.Toolbar.Menu>
                </Stack.Toolbar.Menu>
            </Stack.Toolbar>

            <GalleryGrid
                albumId={albumId}
                cover={album.cover}
                publicCoverKey={album.publicCoverKey}
                items={items}
                status={status}
                onEndReached={loadMore}
                style={{}}
            />

            {actions.pendingDeletion ? (
                <AlbumDeletionBanner album={album} isHost={actions.isHost} onRestore={actions.restore} />
            ) : null}
        </>
    );
}

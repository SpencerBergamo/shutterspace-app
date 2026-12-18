import { toolbarIcon } from "@/src/components/PlatformIcon/toolbar-icon";
import { AlbumAboutSheet, type AlbumSheetAction } from "@/src/components/albums/album-about-sheet";
import { AlbumDeletionBanner } from "@/src/components/albums/album-deletion-banner";
import { AlbumErrorBoundary, withAlbumGallery } from "@/src/components/albums/album-route";
import { useAlbumActions } from "@/src/components/albums/use-album-actions";
import { GalleryGrid } from "@/src/components/gallery/gallery-grid";
import { useAlbumGallery } from "@/src/context/AlbumGalleryContext";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { api } from "@shutterspace/backend/convex/_generated/api";
import { useQuery } from "convex/react";
import { Stack } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, Text, View } from "react-native";

export { AlbumErrorBoundary as ErrorBoundary };

/** Roughly the native sheet's dismiss animation. */
const SHEET_DISMISS_MS = 350;

export default withAlbumGallery(AlbumDetailScreen);

function AlbumDetailScreen() {
    const { colors } = useAppTheme();
    const { albumId, album, items, status, loadMore } = useAlbumGallery();
    const role = useQuery(api.albumMembers.getMembership, { albumId });
    const actions = useAlbumActions(album, role);
    const [aboutOpen, setAboutOpen] = useState(false);
    const [queuedAction, setQueuedAction] = useState<(() => void) | null>(null);

    // Alerts, the share sheet and the Edit form can't present over the native
    // sheet, so close it first and run the action once it has animated away.
    const fromSheet = (run: () => void) => () => {
        setQueuedAction(() => run);
        setAboutOpen(false);
    };

    useEffect(() => {
        if (aboutOpen || !queuedAction) return;
        const timer = setTimeout(() => {
            setQueuedAction(null);
            queuedAction();
        }, SHEET_DISMISS_MS);
        return () => clearTimeout(timer);
    }, [aboutOpen, queuedAction]);

    // ADR-0003 (invite) and the permission model (edit) gate the first group;
    // ADR-0005 the second: the Host deletes or restores, members manage their own data.
    const actionGroups: AlbumSheetAction[][] = [
        [
            ...(actions.canInvite
                ? [{ key: "invite", title: "Invite People", icon: "personAdd" as const, onPress: fromSheet(actions.invite) }]
                : []),
            ...(actions.canEdit
                ? [{ key: "edit", title: "Edit Album", icon: "compose" as const, onPress: fromSheet(actions.showEdit) }]
                : []),
            ...(actions.isHost && actions.pendingDeletion
                ? [{ key: "restore", title: "Restore Album", icon: "restore" as const, onPress: fromSheet(actions.restore) }]
                : []),
        ],
        [
            ...(actions.isHost && !actions.pendingDeletion
                ? [{ key: "delete", title: "Delete Album", icon: "delete" as const, destructive: true, onPress: fromSheet(actions.confirmDeleteAlbum) }]
                : []),
            ...(actions.isMember
                ? [
                    { key: "delete-data", title: "Delete My Data", icon: "delete" as const, destructive: true, onPress: fromSheet(actions.confirmDeleteMyData) },
                    { key: "leave", title: "Leave Album", icon: "logout" as const, destructive: true, onPress: fromSheet(actions.confirmLeave) },
                ]
                : []),
        ],
    ];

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

                {/* Sort By */}
                <Stack.Toolbar.Menu icon={toolbarIcon("filter")} inline title="Sort By">
                    <Stack.Toolbar.MenuAction icon="camera" onPress={() => { }}>
                        Captured
                    </Stack.Toolbar.MenuAction>
                    <Stack.Toolbar.MenuAction icon="clock" onPress={() => { }}>
                        Added
                    </Stack.Toolbar.MenuAction>
                </Stack.Toolbar.Menu>

                <Stack.Toolbar.Button
                    icon={toolbarIcon("info")}
                    accessibilityLabel="Album Info"
                    onPress={() => setAboutOpen(true)}
                />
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

            <AlbumAboutSheet
                album={album}
                role={role}
                isPresented={aboutOpen}
                onDismiss={() => setAboutOpen(false)}
                actionGroups={actionGroups}
            />

            {actions.pendingDeletion ? (
                <AlbumDeletionBanner album={album} isHost={actions.isHost} onRestore={actions.restore} />
            ) : null}
        </>
    );
}

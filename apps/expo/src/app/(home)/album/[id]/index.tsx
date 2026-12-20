import { toolbarIcon } from "@/src/components/PlatformIcon/toolbar-icon";
import { AlbumAboutSheet, type AlbumSheetAction } from "@/src/components/albums/album-about-sheet";
import { AlbumUploadSheet } from "@/src/components/albums/upload/album-upload-sheet";
import { useSystemPickerUpload } from "@/src/components/albums/upload/use-system-picker-upload";
import { AlbumDeletionBanner } from "@/src/components/albums/album-deletion-banner";
import { AlbumErrorBoundary, withAlbumGallery } from "@/src/components/albums/album-route";
import { useAlbumActions } from "@/src/components/albums/use-album-actions";
import { GalleryGrid } from "@/src/components/gallery/gallery-grid";
import { useAlbumGallery } from "@/src/context/AlbumGalleryContext";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { api } from "@shutterspace/backend/convex/_generated/api";
import { useQuery } from "convex/react";
import { Stack } from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useState } from "react";
import {
    ActivityIndicator,
    ScrollView,
    Text,
    useWindowDimensions,
    View,
    type NativeScrollEvent,
    type NativeSyntheticEvent,
} from "react-native";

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
    const [uploadOpen, setUploadOpen] = useState(false);

    // The cover is a full-width square at the top of the grid, under the transparent header.
    // While the header sits over it, header content goes white on the cover's dark scrim.
    const { width: coverHeight } = useWindowDimensions();
    const headerHeight = useHeaderHeight();
    const [headerOverCover, setHeaderOverCover] = useState(true);
    const onGridScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
        const over = e.nativeEvent.contentOffset.y + headerHeight < coverHeight;
        setHeaderOverCover(prev => (prev === over ? prev : over));
    }, [headerHeight, coverHeight]);
    const pickWithSystemPicker = useSystemPickerUpload(albumId, album?.title);
    const [queuedAction, setQueuedAction] = useState<(() => void) | null>(null);

    // Alerts, the share sheet and the Edit form can't present over the native
    // sheet, so close it first and run the action once it has animated away.
    const fromSheet = (run: () => void) => () => {
        setQueuedAction(() => run);
        setAboutOpen(false);
        setUploadOpen(false);
    };

    useEffect(() => {
        if (aboutOpen || uploadOpen || !queuedAction) return;
        const timer = setTimeout(() => {
            setQueuedAction(null);
            queuedAction();
        }, SHEET_DISMISS_MS);
        return () => clearTimeout(timer);
    }, [aboutOpen, uploadOpen, queuedAction]);

    // ADR-0003 (invite) and the permission model (members, edit) gate the first group;
    // ADR-0005 the second: the Host deletes or restores, members manage their own data.
    const actionGroups: AlbumSheetAction[][] = [
        [
            ...(actions.canInvite
                ? [{ key: "invite", title: "Invite People", icon: "personAdd" as const, onPress: fromSheet(actions.invite) }]
                : []),
            ...(actions.canManageMembers
                ? [{ key: "members", title: "Manage Members", icon: "members" as const, onPress: fromSheet(actions.showMembers) }]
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

    const hasCover = Boolean(album.cover || album.publicCoverKey);
    const lightHeader = hasCover && headerOverCover;
    const headerTextColor = lightHeader ? "#ffffff" : colors.text;

    return (
        <>
            <Stack.Screen
                options={{
                    title: album.title,
                    headerTransparent: true,
                    headerShadowVisible: false,
                    headerTitleStyle: { color: headerTextColor },
                    headerLargeTitleStyle: { color: headerTextColor },
                    // iOS 26 glass buttons adapt to what's behind them; Android's plain icons need the tint.
                    ...(process.env.EXPO_OS === "android" ? { headerTintColor: headerTextColor } : {}),
                }}
            />
            <StatusBar style={lightHeader ? "light" : "auto"} animated />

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

            {/* The album's main action: add photos and videos from the device. */}
            <Stack.Toolbar placement="bottom">
                <Stack.Toolbar.Spacer />
                <Stack.Toolbar.Button
                    icon={toolbarIcon("add")}
                    accessibilityLabel="Add Photos and Videos"
                    variant="prominent"

                    tintColor={colors.primary}
                    hidden={!actions.canUpload}
                    onPress={() => setUploadOpen(true)}
                />
            </Stack.Toolbar>

            <GalleryGrid
                albumId={albumId}
                cover={album.cover}
                publicCoverKey={album.publicCoverKey}
                items={items}
                status={status}
                onEndReached={loadMore}
                onScroll={onGridScroll}
                style={{}}
            />

            <AlbumAboutSheet
                album={album}
                role={role}
                isPresented={aboutOpen}
                onDismiss={() => setAboutOpen(false)}
                actionGroups={actionGroups}
                canInvite={actions.canInvite}
            />

            <AlbumUploadSheet
                albumId={albumId}
                albumTitle={album.title}
                isPresented={uploadOpen}
                onDismiss={() => setUploadOpen(false)}
                onUseSystemPicker={fromSheet(() => void pickWithSystemPicker())}
            />

            {actions.pendingDeletion ? (
                <AlbumDeletionBanner album={album} isHost={actions.isHost} onRestore={actions.restore} />
            ) : null}
        </>
    );
}

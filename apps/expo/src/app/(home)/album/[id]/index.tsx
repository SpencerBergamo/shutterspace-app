import { AlbumAboutSheet, type AlbumSheetAction } from "@/src/components/albums/album-about-sheet";
import { AlbumUploadSheet } from "@/src/components/albums/upload/album-upload-sheet";
import { useSystemPickerUpload } from "@/src/components/albums/upload/use-system-picker-upload";
import { AlbumDeletionBanner } from "@/src/components/albums/album-deletion-banner";
import { AlbumErrorBoundary, withAlbumGallery } from "@/src/components/albums/album-route";
import { useAlbumActions } from "@/src/components/albums/use-album-actions";
import { GalleryGrid } from "@/src/components/gallery/gallery-grid";
import { TABLET_NUM_COLUMNS } from "@/src/components/gallery/gallery-layout";
import { GALLERY_LAYOUT_MENU } from "@/src/lib/albumMediaView";
import { AlbumBottomToolbar, AlbumHeaderToolbar, useAlbumBottomClearance } from "@/src/components/toolbars";
import { useAlbumGallery } from "@/src/context/AlbumGalleryContext";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { useIsTablet } from "@/src/hooks/use-is-tablet";
import { useAlbumPreferences } from "@/src/store/useAlbumPreferences";
import { api } from "@shutterspace/backend/convex/_generated/api";
import { useQuery } from "convex/react";
import { router, Stack } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, Text, View } from "react-native";

export { AlbumErrorBoundary as ErrorBoundary };

/** Roughly the native sheet's dismiss animation. */
const SHEET_DISMISS_MS = 350;

export default withAlbumGallery(AlbumDetailScreen);

function AlbumDetailScreen() {
    const { colors } = useAppTheme();
    const { albumId, album, items, status, loadMore, view } = useAlbumGallery();
    const role = useQuery(api.albumMembers.getMembership, { albumId });
    const actions = useAlbumActions(album, role);
    const [aboutOpen, setAboutOpen] = useState(false);
    const [uploadOpen, setUploadOpen] = useState(false);

    // The About and Upload sheets are native hosts the user may never open. Mount them
    // once the JS thread is idle, not while the album opens. A tap that beats that
    // mounts them first and presents on the next frame.
    const [sheetsMounted, setSheetsMounted] = useState(false);
    useEffect(() => {
        if (sheetsMounted) return;
        const handle = requestIdleCallback(() => setSheetsMounted(true), { timeout: 1500 });
        return () => cancelIdleCallback(handle);
    }, [sheetsMounted]);
    const presentSheet = useCallback(
        (present: () => void) => {
            if (sheetsMounted) {
                present();
                return;
            }
            setSheetsMounted(true);
            requestAnimationFrame(present);
        },
        [sheetsMounted],
    );

    // Phones choose 3 or 4 columns; tablets always show 5. The filter and layout
    // menus live in the header toolbar (tablets get the filter only).
    const { isTablet } = useIsTablet();
    const phoneLayout = useAlbumPreferences((state) => state.layout);
    const setPhoneLayout = useAlbumPreferences((state) => state.setLayout);
    const setView = useAlbumPreferences((state) => state.setView);
    const numColumns = isTablet ? TABLET_NUM_COLUMNS : GALLERY_LAYOUT_MENU[phoneLayout].columns;
    const pickWithSystemPicker = useSystemPickerUpload(albumId, album?.title);
    // iPhone adds through the in-app library sheet; iPad and Android go straight
    // to the system photo picker.
    const usesUploadSheet = process.env.EXPO_OS === "ios" && !isTablet;
    const bottomClearance = useAlbumBottomClearance();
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

    // The permission model gates the first group (the sheet adds Add Members to its top, per ADR-0003);
    // ADR-0005 the second: the Host deletes or restores, members manage their own data.
    const actionGroups: AlbumSheetAction[][] = [
        [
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

    return (
        <>
            <Stack.Screen
                options={{
                    title: album.title,
                    headerTransparent: true,
                    headerStyle: { backgroundColor: "transparent" },
                    headerShadowVisible: false,
                    headerTitleStyle: { color: colors.text },
                    headerLargeTitleStyle: { color: colors.text },
                    // iOS 26 glass buttons adapt to what's behind them; Android's plain icons need the tint.
                    ...(process.env.EXPO_OS === "android" ? { headerTintColor: colors.text } : {}),
                }}
            />

            <AlbumHeaderToolbar
                onShowInfo={() => presentSheet(() => setAboutOpen(true))}
                tintColor={colors.text}
                view={view}
                onViewChange={(next) => setView(albumId, next)}
                layout={isTablet ? undefined : phoneLayout}
                onLayoutChange={isTablet ? undefined : setPhoneLayout}
            />

            <GalleryGrid
                albumId={albumId}
                items={items}
                status={status}
                onEndReached={loadMore}
                bottomInset={bottomClearance}
                numColumns={numColumns}
                emptyMessage={view === "mine" ? "You haven't added any photos or videos to this album yet." : undefined}
                style={{}}
            />


            {/* The album's main action: add photos and videos. iPhone has an in-app
                library sheet (which also opens the camera); iPad and Android go straight
                to the system photo picker and get a camera button beside the +. */}
            <AlbumBottomToolbar
                canAdd={actions.canUpload}
                onAdd={usesUploadSheet ? () => presentSheet(() => setUploadOpen(true)) : () => void pickWithSystemPicker()}
                onCamera={() => router.push({ pathname: "/(home)/camera", params: { albumId } })}
                showCamera={!usesUploadSheet}
            />


            {sheetsMounted ? (
            <AlbumAboutSheet
                album={album}
                role={role}
                isPresented={aboutOpen}
                onDismiss={() => setAboutOpen(false)}
                actionGroups={actionGroups}
                canInvite={actions.canInvite}
            />
            ) : null}

            {usesUploadSheet && sheetsMounted ? (
                <AlbumUploadSheet
                    albumId={albumId}
                    albumTitle={album.title}
                    isPresented={uploadOpen}
                    onDismiss={() => setUploadOpen(false)}
                    onUseSystemPicker={fromSheet(() => void pickWithSystemPicker())}
                />
            ) : null}

            {actions.pendingDeletion ? (
                <AlbumDeletionBanner album={album} isHost={actions.isHost} onRestore={actions.restore} />
            ) : null}
        </>
    );
}

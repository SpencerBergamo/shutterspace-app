import PlatformIcon from "@/src/components/PlatformIcon/platform-icon";
import { GalleryVideoBadge } from "@/src/components/gallery/gallery-video-badge";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { useMediaUpload } from "@/src/hooks/media/use-media-upload";
import { useUploadedAssetKeys } from "@/src/hooks/media/use-uploaded-asset-keys";
import { discardPreparedAsset, libraryAssetKey, prepareLibraryAsset } from "@/src/lib/uploads/library-assets";
import { reportRejectedAsset } from "@/src/lib/uploads/upload-queue";
import { FlashList } from "@shopify/flash-list";
import * as Haptics from "expo-haptics";
import { GlassView, isLiquidGlassAvailable } from "expo-glass-effect";
import { Image } from "expo-image";
import { type AssetMetadata, MediaType, presentPermissionsPicker, usePermissions } from "expo-media-library";
import { memo, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import {
    ActivityIndicator,
    Alert,
    Linking,
    Pressable,
    type StyleProp,
    StyleSheet,
    Text,
    useWindowDimensions,
    View,
    type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSheetCamera } from "./album-sheet-camera";
import { UploadSheetHost } from "./upload-sheet-host";
import type { AlbumUploadSheetProps } from "./album-upload-sheet.types";
import { useLibraryAssets } from "./use-library-assets";


const COLUMNS = 3;
const GAP = 2;
/** Roughly the native sheet's dismiss animation; alerts wait for it. */
const SHEET_DISMISS_MS = 350;
/** Height of the bottom bar above its inset, so the last row isn't under it. */
const BAR_CLEARANCE = 72;

type TileState = "selectable" | "uploaded" | "uploading";
type GridItem = { kind: "camera" } | { kind: "asset"; asset: AssetMetadata };

const CAMERA_ITEM: GridItem = { kind: "camera" };

/**
 * The album's "+" sheet: the device's photos and videos, newest first, edge to edge
 * in a native bottom sheet. Anything this device already put in the album is dimmed
 * with a checkmark (matched on `media.assetId`, see `useUploadedAssetKeys`). A camera
 * tile leads the grid and swaps it for a live camera in place; a glass pill filters to what's not uploaded yet; a glass bar at
 * the bottom hints, then becomes "Add N".
 */
export function AlbumUploadSheet({
    albumId,
    albumTitle,
    isPresented,
    onDismiss,
    onUseSystemPicker,
}: AlbumUploadSheetProps) {
    const { colors } = useAppTheme();
    const insets = useSafeAreaInsets();
    const { enqueue } = useMediaUpload();
    const keys = useUploadedAssetKeys(albumId);
    const [permission, requestPermission] = usePermissions({ granularPermissions: ["photo", "video"] });

    const granted = permission?.granted === true;
    const limited = permission?.accessPrivileges === "limited";
    // Only read the library while the sheet is up.
    const { assets, loading, loadMore, reload } = useLibraryAssets(granted && isPresented);

    // The content is laid out once at screen size (see `UploadSheetHost`); the sheet
    // only clips it. `visibleHeight` is how much shows at the settled detent.
    const { width, height } = useWindowDimensions();
    const [visibleHeight, setVisibleHeight] = useState(process.env.EXPO_OS === "ios" ? height / 2 : height);
    const hiddenBelow = Math.max(0, height - visibleHeight);
    const [selected, setSelected] = useState<string[]>([]);
    const [notUploadedOnly, setNotUploadedOnly] = useState(false);
    const [adding, setAdding] = useState(false);
    /** The camera tile swaps the grid for a live camera, in the same sheet at the same height. */
    const [view, setView] = useState<"grid" | "camera">("grid");

    // First open: ask. Later refusals are handled by the empty state.
    useEffect(() => {
        if (isPresented && permission?.status === "undetermined" && permission.canAskAgain) {
            void requestPermission();
        }
    }, [isPresented, permission, requestPermission]);

    const close = () => {
        setSelected([]);
        setView("grid");
        onDismiss();
    };

    const stateOf = useCallback(
        (asset: AssetMetadata): TileState => {
            const key = libraryAssetKey(asset.id);
            if (keys.uploaded.has(key)) return "uploaded";
            if (keys.inFlight.has(key)) return "uploading";
            return "selectable";
        },
        [keys],
    );

    const items = useMemo<GridItem[]>(() => {
        const shown = notUploadedOnly ? assets.filter((asset) => stateOf(asset) === "selectable") : assets;
        return [CAMERA_ITEM, ...shown.map((asset) => ({ kind: "asset" as const, asset }))];
    }, [assets, notUploadedOnly, stateOf]);

    const toggle = useCallback(
        (asset: AssetMetadata) => {
            if (stateOf(asset) !== "selectable") {
                void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
                return;
            }
            void Haptics.selectionAsync();
            setSelected((current) =>
                current.includes(asset.id) ? current.filter((id) => id !== asset.id) : [...current, asset.id],
            );
        },
        [stateOf],
    );

    const addSelected = async () => {
        if (!selected.length || adding) return;
        setAdding(true);
        try {
            const prepared = [];
            // One at a time: each may pull an original down from iCloud.
            for (const id of selected) prepared.push(await prepareLibraryAsset(id));

            // Re-check: an upload may have committed while the sheet was open.
            const ready = prepared.flatMap((result) => (result.ok ? [result.asset] : []));
            const isNew = (key: string) => !keys.uploaded.has(key) && !keys.inFlight.has(key);
            const fresh = ready.filter((asset) => isNew(asset.assetId));
            for (const asset of ready) if (!isNew(asset.assetId)) discardPreparedAsset(asset);
            // The queue owns the cache copies and deletes them when done.
            for (const asset of fresh) enqueue(albumId, asset, { albumTitle, deleteFileOnSuccess: true });
            if (fresh.length) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

            const failed = prepared.flatMap((result) => (result.ok ? [] : [result]));
            for (const f of failed) {
                reportRejectedAsset(albumId, f.detail ?? f.reason, f.filename?.split(".").pop());
            }
            close();
            if (failed.length) {
                setTimeout(() => {
                    Alert.alert(
                        failed.length === 1 ? "1 item couldn't be added" : `${failed.length} items couldn't be added`,
                        failed.map((f) => `${f.filename ?? "Item"}: ${f.reason}`).join("\n"),
                    );
                }, SHEET_DISMISS_MS);
            }
        } finally {
            setAdding(false);
        }
    };

    const tileSize = (width - GAP * (COLUMNS - 1)) / COLUMNS;
    const bottomInset = Math.max(insets.bottom, 12);

    const camera = useSheetCamera({
        albumId,
        albumTitle,
        active: isPresented && view === "camera",
        width,
        bottomInset,
        hiddenBelow,
        onClose: () => setView("grid"),
    });

    let body: ReactNode;
    if (!permission) {
        body = <Centered><ActivityIndicator color={colors.caption} /></Centered>;
    } else if (!granted) {
        body = (
            <Centered>
                <PlatformIcon name="gallery" size={40} color={colors.caption} />
                <Text style={[styles.emptyTitle, { color: colors.text }]}>{"See what you've already added"}</Text>
                <Text style={[styles.emptyBody, { color: colors.caption }]}>
                    {"Allow photo access and Shutterspace marks what you've already put in this album, so nothing gets added twice."}
                </Text>
                <Pressable
                    onPress={() => (permission.canAskAgain ? void requestPermission() : void Linking.openSettings())}
                    style={({ pressed }) => [styles.primaryButton, { backgroundColor: colors.primary }, pressed && { opacity: 0.85 }]}
                >
                    <Text style={styles.primaryText}>{permission.canAskAgain ? "Allow Access" : "Open Settings"}</Text>
                </Pressable>
                <Pressable onPress={onUseSystemPicker} hitSlop={8} style={styles.secondaryButton}>
                    <Text style={[styles.secondaryText, { color: colors.primary }]}>Choose from Photos Instead</Text>
                </Pressable>
            </Centered>
        );
    } else {
        body = (
            <FlashList
                data={items}
                numColumns={COLUMNS}
                keyExtractor={(item) => (item.kind === "camera" ? "camera" : item.asset.id)}
                extraData={{ selected, stateOf, tileSize }}
                contentInsetAdjustmentBehavior="never"
                // The rows under the sheet's visible bottom stay reachable at half height.
                contentContainerStyle={{ paddingBottom: hiddenBelow + bottomInset + BAR_CLEARANCE }}
                onEndReached={loadMore}
                onEndReachedThreshold={1.5}
                ListHeaderComponent={
                    limited ? (
                        <Pressable
                            onPress={async () => {
                                await presentPermissionsPicker(["photo", "video"]);
                                reload();
                            }}
                            style={[styles.banner, { backgroundColor: colors.surface, borderColor: colors.border }]}
                        >
                            <Text style={[styles.bannerText, { color: colors.text }]}>
                                Shutterspace can only see some of your photos.
                            </Text>
                            <Text style={[styles.bannerAction, { color: colors.primary }]}>Manage</Text>
                        </Pressable>
                    ) : null
                }
                ListFooterComponent={
                    loading && assets.length ? <ActivityIndicator style={styles.footer} color={colors.caption} /> : null
                }
                renderItem={({ item, index }) => (
                    <View style={{ paddingRight: index % COLUMNS === COLUMNS - 1 ? 0 : GAP, paddingBottom: GAP }}>
                        {item.kind === "camera" ? (
                            <CameraTile size={tileSize} onPress={() => setView("camera")} />
                        ) : (
                            <UploadTile
                                asset={item.asset}
                                size={tileSize}
                                state={stateOf(item.asset)}
                                selected={selected.includes(item.asset.id)}
                                onPress={toggle}
                            />
                        )}
                    </View>
                )}
            />
        );
    }

    const gridBar = granted ? (
        <View style={{ paddingBottom: bottomInset }}>
            {selected.length ? (
                <Glass style={[styles.addButton, { width: width - 48 }]} tint={colors.primary} interactive>
                    <Pressable onPress={addSelected} disabled={adding} accessibilityRole="button" style={styles.addContent}>
                        {adding ? (
                            <ActivityIndicator color="white" />
                        ) : (
                            <Text style={styles.addText}>
                                {selected.length === 1 ? "Add 1 Item" : `Add ${selected.length} Items`}
                            </Text>
                        )}
                    </Pressable>
                </Glass>
            ) : (
                <Glass style={styles.hint}>
                    <Text style={[styles.hintText, { color: colors.caption }]}>Select photos or videos</Text>
                </Glass>
            )}
        </View>
    ) : null;

    return (
        <UploadSheetHost
            isPresented={isPresented}
            onDismiss={close}
            contentSize={{ width, height }}
            accessory={view === "camera" ? camera.controls : gridBar}
            onVisibleHeightChange={setVisibleHeight}
        >
            <View style={[styles.root, { backgroundColor: colors.background }]}>
                {view === "camera" ? camera.preview : body}

                {granted && view === "grid" ? (
                    <Glass style={styles.filterPill} interactive>
                        <Pressable
                            onPress={() => {
                                void Haptics.selectionAsync();
                                setNotUploadedOnly((value) => !value);
                            }}
                            accessibilityRole="button"
                            accessibilityLabel={notUploadedOnly ? "Showing photos not yet uploaded" : "Showing all photos"}
                            accessibilityHint="Switches between all photos and the ones not in this album yet"
                            style={styles.pillContent}
                        >
                            <Text style={[styles.pillText, { color: colors.text }]}>
                                {notUploadedOnly ? "Not Uploaded" : "All Photos"}
                            </Text>
                        </Pressable>
                    </Glass>
                ) : null}
            </View>
        </UploadSheetHost>
    );
}

/** Liquid Glass where available; a translucent surface elsewhere (Android, older iOS). */
function Glass({
    style,
    tint,
    interactive,
    children,
}: {
    style: StyleProp<ViewStyle>;
    tint?: string;
    interactive?: boolean;
    children: ReactNode;
}) {
    const { colors } = useAppTheme();
    if (isLiquidGlassAvailable()) {
        return (
            <GlassView style={style} glassEffectStyle="regular" tintColor={tint} isInteractive={interactive}>
                {children}
            </GlassView>
        );
    }
    return <View style={[style, { backgroundColor: tint ?? `${colors.surface}EB` }]}>{children}</View>;
}

function CameraTile({ size, onPress }: { size: number; onPress: () => void }) {
    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel="Take a photo or video"
            style={({ pressed }) => [styles.cameraTile, { width: size, height: size }, pressed && { opacity: 0.8 }]}
        >
            <PlatformIcon name="cameraFill" size={30} color="white" />
        </Pressable>
    );
}

const UploadTile = memo(function UploadTile({
    asset,
    size,
    state,
    selected,
    onPress,
}: {
    asset: AssetMetadata;
    size: number;
    state: TileState;
    selected: boolean;
    onPress: (asset: AssetMetadata) => void;
}) {
    const { colors } = useAppTheme();
    const marked = state !== "selectable";

    return (
        <Pressable
            onPress={() => onPress(asset)}
            accessibilityRole="button"
            accessibilityState={{ selected, disabled: marked }}
            accessibilityLabel={[
                asset.mediaType === MediaType.VIDEO ? "Video" : "Photo",
                state === "uploaded" ? "already in this album" : state === "uploading" ? "uploading" : null,
            ].filter(Boolean).join(", ")}
            style={{ width: size, height: size, backgroundColor: colors.placeholder }}
        >
            <Image
                source={{ uri: asset.id }}
                style={[StyleSheet.absoluteFill, marked && styles.dimmed]}
                contentFit="cover"
                recyclingKey={asset.id}
                transition={0}
            />

            {asset.mediaType === MediaType.VIDEO ? <GalleryVideoBadge durationMs={asset.duration} /> : null}

            {/* Centered over the dimmed photo: a checkmark once it's in the album, a spinner while it uploads. */}
            {marked ? (
                <View style={[StyleSheet.absoluteFill, styles.markedCenter]} pointerEvents="none">
                    <View style={styles.markedBadge}>
                        {state === "uploaded" ? (
                            <PlatformIcon name="checkmark" size={20} color="white" />
                        ) : (
                            <ActivityIndicator size="small" color="white" />
                        )}
                    </View>
                </View>
            ) : null}

            {selected ? (
                <View style={[StyleSheet.absoluteFill, styles.selectedOverlay, { borderColor: colors.primary }]}>
                    <View style={[styles.check, { backgroundColor: colors.primary }]}>
                        <PlatformIcon name="checkmark" size={14} color="white" />
                    </View>
                </View>
            ) : null}
        </Pressable>
    );
});

function Centered({ children }: { children: ReactNode }) {
    return <View style={styles.centered}>{children}</View>;
}

const styles = StyleSheet.create({
    root: {
        flex: 1,
    },
    centered: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 32,
        gap: 12,
    },
    emptyTitle: {
        fontSize: 20,
        fontWeight: "700",
        textAlign: "center",
        marginTop: 4,
    },
    emptyBody: {
        fontSize: 15,
        lineHeight: 21,
        textAlign: "center",
    },
    primaryButton: {
        marginTop: 8,
        paddingVertical: 14,
        borderRadius: 14,
        borderCurve: "continuous",
        alignSelf: "stretch",
        alignItems: "center",
    },
    primaryText: {
        color: "white",
        fontSize: 16,
        fontWeight: "600",
    },
    secondaryButton: {
        paddingVertical: 8,
    },
    secondaryText: {
        fontSize: 15,
        fontWeight: "600",
    },
    banner: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        margin: 12,
        marginTop: 28,
        padding: 14,
        borderRadius: 14,
        borderCurve: "continuous",
        borderWidth: StyleSheet.hairlineWidth,
    },
    bannerText: {
        flex: 1,
        fontSize: 14,
    },
    bannerAction: {
        fontSize: 14,
        fontWeight: "600",
    },
    footer: {
        paddingVertical: 24,
    },
    cameraTile: {
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "#1C1F21",
    },
    filterPill: {
        position: "absolute",
        top: 20,
        right: 24,
        borderRadius: 20,
        overflow: "hidden",
    },
    pillContent: {
        paddingHorizontal: 16,
        paddingVertical: 9,
    },
    pillText: {
        fontSize: 15,
        fontWeight: "600",
    },
    hint: {
        borderRadius: 24,
        overflow: "hidden",
        paddingHorizontal: 20,
        paddingVertical: 13,
    },
    hintText: {
        fontSize: 15,
    },
    addButton: {
        borderRadius: 26,
        overflow: "hidden",
    },
    addContent: {
        alignItems: "center",
        justifyContent: "center",
        paddingVertical: 15,
    },
    addText: {
        color: "white",
        fontSize: 17,
        fontWeight: "600",
    },
    dimmed: {
        opacity: 0.4,
    },
    markedCenter: {
        alignItems: "center",
        justifyContent: "center",
    },
    markedBadge: {
        width: 38,
        height: 38,
        borderRadius: 19,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(0,0,0,0.5)",
    },
    selectedOverlay: {
        borderWidth: 3,
    },
    check: {
        position: "absolute",
        right: 6,
        top: 6,
        width: 22,
        height: 22,
        borderRadius: 11,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: 1.5,
        borderColor: "white",
    },
});

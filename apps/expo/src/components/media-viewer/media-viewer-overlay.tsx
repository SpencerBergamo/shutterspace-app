import Avatar from "@/src/components/Avatar";
import { toolbarIcon } from "@/src/components/PlatformIcon/toolbar-icon";
import { formatMediaTimestamp } from "@/src/utils/formatters";
import { MenuView, type MenuAction } from "@expo/ui/community/menu";
import { api } from "@shutterspace/backend/convex/_generated/api";
import type { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import type { Media } from "@shutterspace/backend/types/Media";
import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Alert, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { applyReaction } from "./reactions";
import { errorMessage, useMediaActions } from "./use-media-actions";
import { ReactionButton, ViewerButton, ViewerCircle } from "./viewer-buttons";
import { actionsShown, useViewerChrome } from "./viewer-chrome";

export type MediaDetails = NonNullable<FunctionReturnType<typeof api.mediaDetails.getMediaDetails>>;

const FADE_MS = 180;
const AVATAR_SIZE = 36;

interface MediaViewerOverlayProps {
    albumId: Id<"albums">;
    /** The item on screen; undefined while it loads. */
    media: Media | undefined;
    /** Its details; undefined while loading, null if it became unavailable. */
    details: MediaDetails | null | undefined;
    /** Archived albums are read-only, so captions can't be edited there. */
    albumReadOnly: boolean;
    onClose: () => void;
    onDelete: () => void;
}

/**
 * Overlay above the media pager. Top: close and the ••• menu (caption, save,
 * move, flag, delete; each only when allowed). Bottom: who uploaded it and the
 * caption (or date), then reactions and comments.
 */
export function MediaViewerOverlay({ albumId, media, details, albumReadOnly, onClose, onDelete }: MediaViewerOverlayProps) {
    const insets = useSafeAreaInsets();
    const chrome = useViewerChrome();
    const { download, downloading, report } = useMediaActions(albumId);
    const setReaction = useMutation(api.reactions.setReaction).withOptimisticUpdate((store, { mediaId, emoji }) => {
        const current = store.getQuery(api.mediaDetails.getMediaDetails, { mediaId });
        if (!current) return;
        store.setQuery(api.mediaDetails.getMediaDetails, { mediaId }, {
            ...current,
            reactions: applyReaction(current.reactions, emoji),
        });
    });

    const shown = chrome ? actionsShown(chrome) : true;
    const kindLabel = media?.identifier.type === "video" ? "Video" : "Photo";

    const onReact = (emoji: string | null) => {
        if (!media) return;
        setReaction({ mediaId: media._id, emoji }).catch((error: unknown) =>
            Alert.alert("Couldn't react", errorMessage(error)),
        );
    };

    const openSheet = (sheet: "comments" | "caption" | "move") => {
        if (!media) return;
        router.push({ pathname: `/album/[id]/${sheet}/[mediaId]`, params: { id: albumId, mediaId: media._id } });
    };

    const permissions = details?.permissions;
    const menuActions: MenuAction[] = [
        {
            id: "manage",
            title: "",
            displayInline: true,
            subactions: [
                {
                    id: "caption",
                    title: details?.caption ? "Edit Caption" : "Add Caption",
                    image: toolbarIcon("caption"),
                    attributes: { hidden: !permissions?.editCaption || albumReadOnly },
                },
                {
                    id: "download",
                    title: downloading ? "Saving…" : "Save to Photos",
                    image: toolbarIcon("save"),
                    // Stream serves videos as HLS only; there's no file to save yet.
                    attributes: { hidden: media?.identifier.type !== "image", disabled: downloading },
                },
                {
                    id: "move",
                    title: "Move to Album",
                    image: toolbarIcon("move"),
                    attributes: { hidden: !permissions?.move },
                },
            ],
        },
        {
            id: "moderate",
            title: "",
            displayInline: true,
            subactions: [
                {
                    id: "report",
                    title: details?.reportedByMe ? "Flagged" : "Flag Inappropriate",
                    image: toolbarIcon("flag"),
                    attributes: { hidden: !permissions?.report, disabled: details?.reportedByMe },
                },
                {
                    id: "delete",
                    title: `Delete ${kindLabel}`,
                    image: toolbarIcon("delete"),
                    attributes: { destructive: true, hidden: !permissions?.delete },
                },
            ],
        },
    ];

    const onMenuAction = (id: string) => {
        if (!media) return;
        if (id === "caption") openSheet("caption");
        else if (id === "download") void download(media);
        else if (id === "move") openSheet("move");
        else if (id === "report") report(media, kindLabel);
        else if (id === "delete") onDelete();
    };

    const uploaderName = details?.uploader?.nickname ?? (details ? "Deleted user" : "");
    const subtitle = details ? (details.caption ?? formatMediaTimestamp(details.takenAt)) : "";

    return (
        <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
            <StatusBar style="light" hidden={!shown} animated />

            {shown ? (
                <Animated.View
                    entering={FadeIn.duration(FADE_MS)}
                    exiting={FadeOut.duration(FADE_MS)}
                    style={[styles.top, { paddingTop: insets.top + 4 }]}
                    pointerEvents="box-none"
                >
                    <LinearGradient
                        colors={["rgba(0,0,0,0.55)", "transparent"]}
                        style={StyleSheet.absoluteFill}
                        pointerEvents="none"
                    />
                    <ViewerButton icon="close" accessibilityLabel="Close" onPress={onClose} testID="viewer-close" />
                    {details ? (
                        <MenuView actions={menuActions} onPressAction={({ nativeEvent }) => onMenuAction(nativeEvent.event)}>
                            <View accessible accessibilityRole="button" accessibilityLabel="More options" testID="viewer-more">
                                <ViewerCircle icon="more" />
                            </View>
                        </MenuView>
                    ) : null}
                </Animated.View>
            ) : null}

            {shown && media ? (
                <Animated.View
                    entering={FadeIn.duration(FADE_MS)}
                    exiting={FadeOut.duration(FADE_MS)}
                    style={[styles.bottom, { paddingBottom: insets.bottom + 8 }]}
                    pointerEvents="box-none"
                    onLayout={(e) => chrome?.setActionsHeight(e.nativeEvent.layout.height)}
                >
                    <LinearGradient
                        colors={["transparent", "rgba(0,0,0,0.6)"]}
                        style={StyleSheet.absoluteFill}
                        pointerEvents="none"
                    />
                    <View style={styles.info} testID="viewer-info">
                        {details ? (
                            <>
                                <Avatar
                                    nickname={uploaderName}
                                    avatarKey={details.uploader?.avatarKey}
                                    ssoAvatarUrl={details.uploader?.ssoAvatarUrl}
                                    size={AVATAR_SIZE}
                                />
                                <View style={styles.infoText}>
                                    <Text style={styles.name} numberOfLines={1}>
                                        {uploaderName}
                                    </Text>
                                    <Text style={styles.subtitle} numberOfLines={3}>
                                        {subtitle}
                                    </Text>
                                </View>
                            </>
                        ) : null}
                    </View>
                    {details ? (
                        <View style={styles.buttons}>
                            <ReactionButton
                                mine={details.reactions.mine}
                                counts={details.reactions.counts}
                                total={details.reactions.total}
                                onReact={onReact}
                            />
                            <ViewerButton
                                icon="comment"
                                accessibilityLabel={`Comments, ${details.commentCount}`}
                                badge={details.commentCount}
                                onPress={() => openSheet("comments")}
                                testID="viewer-comments"
                            />
                        </View>
                    ) : null}
                </Animated.View>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    top: {
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        paddingHorizontal: 16,
        paddingBottom: 24,
    },
    bottom: {
        position: "absolute",
        bottom: 0,
        left: 0,
        right: 0,
        flexDirection: "row",
        alignItems: "flex-end",
        gap: 12,
        paddingHorizontal: 16,
        paddingTop: 32,
    },
    info: {
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        minHeight: 48,
    },
    infoText: {
        flex: 1,
        gap: 1,
    },
    name: {
        color: "#fff",
        fontSize: 15,
        fontWeight: "600",
    },
    subtitle: {
        color: "rgba(255,255,255,0.85)",
        fontSize: 14,
        lineHeight: 19,
    },
    buttons: {
        flexDirection: "row",
        gap: 12,
    },
});

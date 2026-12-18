import Avatar from "@/src/components/Avatar";
import PlatformIcon from "@/src/components/PlatformIcon/platform-icon";
import { useAppTheme } from "@/src/context/AppThemeContext";
import useAlbumCover from "@/src/hooks/media/use-album-cover";
import useMediaDelivery from "@/src/hooks/media/use-media-delivery";
import { notificationHref, notificationRuns, notificationText } from "@/src/lib/notificationText";
import { formatRelativeTime } from "@/src/utils/formatters";
import type { InboxNotification } from "@shutterspace/backend/types/Notification";
import type { Media } from "@shutterspace/backend/types/Media";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { router } from "expo-router";
import { memo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

const AVATAR_SIZE = 44;
const STACKED_AVATAR_SIZE = 32;
const THUMB_SIZE = 48;

interface InboxRowProps {
    notification: InboxNotification;
    /** Changed since the inbox was last opened. */
    unread: boolean;
}

/** One inbox notification: who, what, when, and the photo or album it's about. */
function InboxRow({ notification: n, unread }: InboxRowProps) {
    const { colors } = useAppTheme();
    const when = formatRelativeTime(n.updatedAt);

    return (
        <Pressable
            testID="inbox-row"
            accessibilityRole="button"
            accessibilityLabel={`${unread ? "New. " : ""}${notificationText(n)}. ${when}`}
            onPress={() => {
                void Haptics.selectionAsync();
                router.push(notificationHref(n) as never);
            }}
            style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.grey2 }]}
        >
            <View style={[styles.unreadDot, unread && { backgroundColor: colors.primary }]} />

            <Leading notification={n} />

            <View style={styles.body}>
                <Text numberOfLines={3} style={[styles.message, { color: colors.text }]}>
                    {notificationRuns(n).map((run, index) => (
                        <Text key={index} style={run.strong ? styles.strong : undefined}>
                            {run.text}
                        </Text>
                    ))}
                </Text>
                <Text style={[styles.time, { color: unread ? colors.primary : colors.caption }]}>{when}</Text>
            </View>

            {n.media ? <MediaThumb media={n.media} /> : <AlbumThumb album={n.album} />}
        </Pressable>
    );
}

export default memo(InboxRow);

/** The people behind it: one avatar, two overlapping for a group, or an album glyph for system events. */
function Leading({ notification: n }: { notification: InboxNotification }) {
    const { colors } = useAppTheme();
    const [first, second] = n.actors;

    if (!first) {
        return (
            <View style={[styles.systemIcon, { backgroundColor: colors.grey2 }]}>
                <PlatformIcon name={n.kind === "album_archived" ? "archive" : "gallery"} size={20} color={colors.caption} />
            </View>
        );
    }

    if (second) {
        return (
            <View style={styles.stack} pointerEvents="none">
                <View style={styles.stackBack}>
                    <Avatar nickname={second.nickname} avatarKey={second.avatarKey} ssoAvatarUrl={second.ssoAvatarUrl} size={STACKED_AVATAR_SIZE} />
                </View>
                <View style={[styles.stackFront, { borderColor: colors.background }]}>
                    <Avatar nickname={first.nickname} avatarKey={first.avatarKey} ssoAvatarUrl={first.ssoAvatarUrl} size={STACKED_AVATAR_SIZE} />
                </View>
            </View>
        );
    }

    return (
        <View pointerEvents="none">
            <Avatar nickname={first.nickname} avatarKey={first.avatarKey} ssoAvatarUrl={first.ssoAvatarUrl} size={AVATAR_SIZE} />
        </View>
    );
}

function MediaThumb({ media }: { media: Media }) {
    const { colors } = useAppTheme();
    const { thumbnail, imageCacheKey } = useMediaDelivery({ media: media.status === "ready" ? media : undefined });

    return (
        <View style={[styles.thumb, { backgroundColor: colors.placeholder }]}>
            {thumbnail ? (
                <Image
                    source={{ uri: thumbnail, cacheKey: imageCacheKey }}
                    style={StyleSheet.absoluteFill}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                    recyclingKey={media._id}
                    accessibilityIgnoresInvertColors
                />
            ) : null}
        </View>
    );
}

function AlbumThumb({ album }: { album: InboxNotification["album"] }) {
    const { colors } = useAppTheme();
    const { coverUrl, cacheKey } = useAlbumCover(album._id, {
        cover: album.cover,
        publicCoverKey: album.publicCoverKey,
    });

    return (
        <View style={[styles.thumb, { backgroundColor: colors.placeholder }]}>
            {coverUrl && cacheKey ? (
                <Image
                    source={{ uri: coverUrl, cacheKey }}
                    style={StyleSheet.absoluteFill}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                    recyclingKey={album._id}
                    accessibilityIgnoresInvertColors
                />
            ) : (
                <PlatformIcon name="gallery" size={18} color={colors.caption} />
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    row: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingVertical: 12,
        paddingLeft: 8,
        paddingRight: 16,
    },
    unreadDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
    },
    body: {
        flex: 1,
        gap: 3,
    },
    message: {
        fontSize: 15,
        lineHeight: 20,
    },
    strong: {
        fontWeight: "600",
    },
    time: {
        fontSize: 13,
        fontVariant: ["tabular-nums"],
    },
    systemIcon: {
        width: AVATAR_SIZE,
        height: AVATAR_SIZE,
        borderRadius: AVATAR_SIZE / 2,
        alignItems: "center",
        justifyContent: "center",
    },
    stack: {
        width: AVATAR_SIZE,
        height: AVATAR_SIZE,
    },
    stackBack: {
        position: "absolute",
        top: 0,
        right: 0,
    },
    stackFront: {
        position: "absolute",
        bottom: -2,
        left: -2,
        borderWidth: 2,
        borderRadius: STACKED_AVATAR_SIZE / 2 + 2,
    },
    thumb: {
        width: THUMB_SIZE,
        height: THUMB_SIZE,
        borderRadius: 10,
        borderCurve: "continuous",
        overflow: "hidden",
        alignItems: "center",
        justifyContent: "center",
    },
});

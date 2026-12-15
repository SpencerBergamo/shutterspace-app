import PlatformIcon from "@/src/components/PlatformIcon/platform-icon";
import { useAppTheme } from "@/src/context/AppThemeContext";
import useAlbumCover from "@/src/hooks/media/use-album-cover";
import { isAlbumReadOnly, type AlbumSortOption } from "@/src/lib/albumSort";
import { rememberAlbum } from "@/src/lib/albumSnapshotCache";
import { formatAlbumDate, formatRelativeTime } from "@/src/utils/formatters";
import { Album } from "@shutterspace/backend/types/Album";
import { Image } from "expo-image";
import { Link } from "expo-router";
import { memo, useEffect } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";

interface AlbumListCardProps {
    album: Album;
    href: string;
    /** Picks the date shown under the title: creation date when sorted by newest, else last activity. */
    sortBy?: AlbumSortOption;
    /** Tablet sizing: rounder corners and larger type for bigger tiles. */
    large?: boolean;
}

/** Caption under an album's title, matched to how the list is sorted. */
export function albumMetaText(album: Pick<Album, "_creationTime" | "updatedAt">, sortBy?: AlbumSortOption): string {
    if (sortBy === "created") return `Created ${formatAlbumDate(album._creationTime)}`;
    return `Updated ${formatRelativeTime(album.updatedAt)}`;
}

/** Cover image (or placeholder) for an album, filling its parent. */
export function AlbumCoverImage({ album, iconSize = 40 }: { album: Album; iconSize?: number }) {
    const { colors, isDark } = useAppTheme();
    const { requesting, coverUrl, cacheKey } = useAlbumCover(album._id, {
        cover: album.cover,
        publicCoverKey: album.publicCoverKey,
    });

    if (coverUrl && cacheKey) {
        return (
            <Image
                source={{ uri: coverUrl, cacheKey }}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
                cachePolicy="memory-disk"
                transition={150}
                accessibilityIgnoresInvertColors
            />
        );
    }

    return (
        <View
            style={[StyleSheet.absoluteFill, styles.placeholder, { backgroundColor: isDark ? "#22282B" : "#E6ECEC" }]}
        >
            {requesting ? (
                <ActivityIndicator size="small" color={colors.caption} />
            ) : (
                <PlatformIcon name="gallery" size={iconSize} color={colors.caption} />
            )}
        </View>
    );
}

export function ArchivedBadge() {
    return (
        <View style={styles.badge}>
            <PlatformIcon name="archive" size={11} color="#FFFFFF" />
            <Text style={styles.badgeText}>Archived</Text>
        </View>
    );
}

function AlbumListCard({ album, href, sortBy, large = false }: AlbumListCardProps) {
    const { colors } = useAppTheme();
    const readOnly = isAlbumReadOnly(album);

    useEffect(() => {
        rememberAlbum(album);
    }, [album]);

    return (
        <Link href={href} asChild>
            <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${album.title}${readOnly ? ", archived" : ""}. ${albumMetaText(album, sortBy)}`}
                style={styles.card}
            >
                {/* Link's asChild drops function styles, so press feedback lives on an inner view. */}
                {({ pressed }) => (
                    <View style={[styles.cardContent, pressed && styles.pressed]}>
                        <View
                            testID="album-tile-cover"
                            style={{
                                borderRadius: large ? 26 : 20,
                                borderCurve: "continuous",
                                overflow: "hidden",
                                width: "100%",
                                aspectRatio: 1,
                                backgroundColor: colors.grey2,
                            }}
                        >
                            <Link.AppleZoom>
                                <View style={StyleSheet.absoluteFill}>
                                    <AlbumCoverImage album={album} />
                                </View>
                            </Link.AppleZoom>
                            {readOnly ? (
                                <View style={styles.badgeSlot}>
                                    <ArchivedBadge />
                                </View>
                            ) : null}
                        </View>

                        <View style={styles.text}>
                            <Text
                                numberOfLines={1}
                                style={[styles.title, large && styles.titleLarge, { color: colors.text }]}
                            >
                                {album.title}
                            </Text>
                            <Text
                                numberOfLines={1}
                                style={[styles.meta, large && styles.metaLarge, { color: colors.caption }]}
                            >
                                {albumMetaText(album, sortBy)}
                            </Text>
                        </View>
                    </View>
                )}
            </Pressable>
        </Link>
    );
}

export default memo(AlbumListCard);

const styles = StyleSheet.create({
    card: {
        width: "100%",
    },
    cardContent: {
        gap: 8,
    },
    pressed: {
        opacity: 0.8,
        transform: [{ scale: 0.98 }],
    },
    placeholder: {
        alignItems: "center",
        justifyContent: "center",
    },
    text: {
        gap: 2,
        paddingHorizontal: 2,
    },
    title: {
        fontSize: 16,
        fontWeight: "600",
        letterSpacing: -0.2,
    },
    meta: {
        fontSize: 13,
        fontVariant: ["tabular-nums"],
    },
    titleLarge: {
        fontSize: 18,
    },
    metaLarge: {
        fontSize: 14,
    },
    badgeSlot: {
        position: "absolute",
        top: 10,
        left: 10,
    },
    badge: {
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 999,
        backgroundColor: "rgba(0,0,0,0.55)",
    },
    badgeText: {
        color: "#FFFFFF",
        fontSize: 11,
        fontWeight: "600",
    },
});

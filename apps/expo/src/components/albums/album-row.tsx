import PlatformIcon from "@/src/components/PlatformIcon/platform-icon";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { isAlbumPendingDeletion } from "@/src/lib/albumDeletion";
import { type AlbumSortOption } from "@/src/lib/albumSort";
import { rememberAlbum } from "@/src/lib/albumSnapshotCache";
import { Album } from "@shutterspace/backend/types/Album";
import { Link } from "expo-router";
import { memo, useEffect } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { AlbumCoverImage, albumMetaText, albumStatusLabel } from "./album-list-card";

interface AlbumRowProps {
    album: Album;
    href: string;
    sortBy?: AlbumSortOption;
}

/** Compact list layout: thumbnail, title, description and activity. Scans faster than the grid when there are many albums. */
function AlbumRow({ album, href, sortBy }: AlbumRowProps) {
    const { colors } = useAppTheme();
    const statusLabel = albumStatusLabel(album);
    const pendingDeletion = isAlbumPendingDeletion(album);

    useEffect(() => {
        rememberAlbum(album);
    }, [album]);

    return (
        <Link href={href} asChild>
            <Pressable
                testID="album-row"
                accessibilityRole="button"
                accessibilityLabel={`${album.title}${statusLabel ? `, ${statusLabel.toLowerCase()}` : ""}. ${albumMetaText(album, sortBy)}`}
                style={styles.pressable}
            >
                {/* Link's asChild drops function styles, so press feedback lives on an inner view. */}
                {({ pressed }) => (
                    <View style={[styles.row, { backgroundColor: pressed ? colors.grey2 : colors.surface }]}>
                        <View style={[styles.thumb, { backgroundColor: colors.grey2 }]}>
                            <Link.AppleZoom>
                                <View style={StyleSheet.absoluteFill}>
                                    <AlbumCoverImage album={album} iconSize={24} />
                                </View>
                            </Link.AppleZoom>
                        </View>

                        <View style={styles.body}>
                            <Text numberOfLines={1} style={[styles.title, { color: colors.text }]}>
                                {album.title}
                            </Text>
                            {album.description ? (
                                <Text numberOfLines={1} style={[styles.description, { color: colors.caption }]}>
                                    {album.description}
                                </Text>
                            ) : null}
                            <View style={styles.metaRow}>
                                {statusLabel ? (
                                    <>
                                        <PlatformIcon
                                            name={pendingDeletion ? "delete" : "archive"}
                                            size={12}
                                            color={pendingDeletion ? colors.danger : colors.secondary}
                                        />
                                        <Text style={[styles.meta, { color: pendingDeletion ? colors.danger : colors.secondary }]}>
                                            {statusLabel}
                                        </Text>
                                        <Text style={[styles.meta, { color: colors.caption }]}>·</Text>
                                    </>
                                ) : null}
                                <Text numberOfLines={1} style={[styles.meta, { color: colors.caption }]}>
                                    {albumMetaText(album, sortBy)}
                                </Text>
                            </View>
                        </View>

                        <PlatformIcon name="chevronRight" size={14} color={colors.caption} />
                    </View>
                )}
            </Pressable>
        </Link>
    );
}

export default memo(AlbumRow);

const styles = StyleSheet.create({
    pressable: {
        width: "100%",
    },
    row: {
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
        padding: 10,
        paddingRight: 16,
        borderRadius: 20,
        borderCurve: "continuous",
    },
    thumb: {
        width: 64,
        height: 64,
        borderRadius: 14,
        borderCurve: "continuous",
        overflow: "hidden",
    },
    body: {
        flex: 1,
        gap: 2,
    },
    title: {
        fontSize: 16,
        fontWeight: "600",
        letterSpacing: -0.2,
    },
    description: {
        fontSize: 14,
    },
    metaRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
    },
    meta: {
        fontSize: 13,
        fontVariant: ["tabular-nums"],
    },
});

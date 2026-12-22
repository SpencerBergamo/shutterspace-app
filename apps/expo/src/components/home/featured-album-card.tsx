import { AlbumLink } from "@/src/components/albums/album-link";
import { AlbumCoverImage, AlbumStatusBadge } from "@/src/components/albums/album-list-card";
import PlatformIcon from "@/src/components/PlatformIcon/platform-icon";
import { isAlbumReadOnly } from "@/src/lib/albumSort";
import { formatRelativeTime } from "@/src/utils/formatters";
import type { Album } from "@shutterspace/backend/types/Album";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { Link, router } from "expo-router";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { isWideLayout } from "@/src/lib/albumGridLayout";
import { GlassPanel } from "./glass-panel";

interface FeaturedAlbumCardProps {
    album: Album;
}

/**
 * "Jump back in": the album with the latest activity, full-bleed, with a
 * shortcut to shoot straight into it.
 */
export function FeaturedAlbumCard({ album }: FeaturedAlbumCardProps) {
    const { width } = useWindowDimensions();
    // Grows with the screen (a cinematic banner on tablets) but never dominates it.
    const height = isWideLayout(width) ? Math.min(420, Math.round(width * 0.32)) : 240;
    const readOnly = isAlbumReadOnly(album);
    const href = `/(home)/album/${album._id}`;

    const openCamera = () => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        router.push({ pathname: "/(home)/camera", params: { albumId: album._id } });
    };

    return (
        <View style={styles.wrapper}>
            <AlbumLink
                album={album}
                href={href}
                testID="featured-album"
                accessibilityLabel={`Jump back in: ${album.title}, updated ${formatRelativeTime(album.updatedAt)}`}
            >
                    {/*
                      * The inner view carries the card's size and shape: Link's asChild doesn't
                      * reliably pass the Pressable's style through, and every other child is
                      * absolutely positioned, so a dropped style collapsed the card to zero height.
                      */}
                    {({ pressed }) => (
                        <View style={[styles.card, { height }, pressed && styles.pressedContent]}>
                            <Link.AppleZoom>
                                <View style={StyleSheet.absoluteFill}>
                                    <AlbumCoverImage album={album} iconSize={56} />
                                </View>
                            </Link.AppleZoom>
                            <LinearGradient
                                colors={["rgba(0,0,0,0)", "rgba(0,0,0,0.15)", "rgba(0,0,0,0.75)"]}
                                locations={[0, 0.45, 1]}
                                style={StyleSheet.absoluteFill}
                                pointerEvents="none"
                            />

                            <View style={styles.topRow} pointerEvents="none">
                                <View style={styles.eyebrow}>
                                    <Text style={styles.eyebrowText}>JUMP BACK IN</Text>
                                </View>
                                {readOnly ? <AlbumStatusBadge album={album} /> : null}
                            </View>

                            <View style={[styles.bottom, !readOnly && styles.bottomWithAction]} pointerEvents="none">
                                <Text numberOfLines={2} style={styles.title}>
                                    {album.title}
                                </Text>
                                <Text numberOfLines={1} style={styles.meta}>
                                    {`Updated ${formatRelativeTime(album.updatedAt)}`}
                                    {album.description ? `  ·  ${album.description}` : ""}
                                </Text>
                            </View>
                        </View>
                    )}
            </AlbumLink>

            {readOnly ? null : (
                <Pressable
                    testID="featured-album-camera"
                    accessibilityRole="button"
                    accessibilityLabel={`Open camera in ${album.title}`}
                    onPress={openCamera}
                    hitSlop={8}
                    style={({ pressed }) => [styles.cameraButton, pressed && styles.pressed]}
                >
                    <GlassPanel interactive tintColor="rgba(9,173,169,0.85)" style={styles.cameraGlass}>
                        <PlatformIcon name="cameraFill" size={22} color="#FFFFFF" />
                    </GlassPanel>
                </Pressable>
            )}
        </View>
    );
}

const CARD_RADIUS = 28;

const styles = StyleSheet.create({
    wrapper: {
        marginBottom: 28,
    },
    card: {
        height: 240,
        borderRadius: CARD_RADIUS,
        borderCurve: "continuous",
        overflow: "hidden",
        backgroundColor: "#1C1F21",
    },
    pressed: {
        opacity: 0.9,
        transform: [{ scale: 0.985 }],
    },
    pressedContent: {
        opacity: 0.85,
    },
    topRow: {
        position: "absolute",
        top: 16,
        left: 16,
        right: 16,
        flexDirection: "row",
        justifyContent: "space-between",
    },
    eyebrow: {
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 999,
        backgroundColor: "rgba(0,0,0,0.4)",
    },
    eyebrowText: {
        color: "#FFFFFF",
        fontSize: 11,
        fontWeight: "700",
        letterSpacing: 1.2,
    },
    bottom: {
        position: "absolute",
        left: 20,
        right: 20,
        bottom: 18,
        gap: 4,
    },
    bottomWithAction: {
        right: 84,
    },
    title: {
        color: "#FFFFFF",
        fontSize: 26,
        fontWeight: "800",
        letterSpacing: -0.6,
    },
    meta: {
        color: "rgba(255,255,255,0.85)",
        fontSize: 14,
        fontWeight: "500",
    },
    cameraButton: {
        position: "absolute",
        right: 16,
        bottom: 16,
    },
    cameraGlass: {
        width: 56,
        height: 56,
        borderRadius: 28,
        alignItems: "center",
        justifyContent: "center",
    },
});

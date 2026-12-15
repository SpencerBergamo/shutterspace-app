import PlatformIcon from "@/src/components/PlatformIcon/platform-icon";
import type { PlatformIconName } from "@/src/components/PlatformIcon/platform-icon.types";
import { toolbarIcon } from "@/src/components/PlatformIcon/toolbar-icon";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { MenuView, type MenuAction } from "@expo/ui/community/menu";
import * as Haptics from "expo-haptics";
import { useRef } from "react";
import { Platform, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import { KeyboardStickyView } from "react-native-keyboard-controller";
import Animated, { FadeIn, FadeOut, LinearTransition } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GlassPanel } from "./glass-panel";

export const DOCK_HEIGHT = 56;
const DOCK_MAX_WIDTH = 560;

/** Built on render: on Android `toolbarIcon` writes drawable files, which shouldn't happen at import. */
function addMenuActions(): MenuAction[] {
    return [
        { id: "create", title: "New Album", image: toolbarIcon("albumAdd") },
        { id: "join", title: "Join with Invite", image: toolbarIcon("ticket") },
    ];
}
const DOCK_MARGIN = 12;
const transition = LinearTransition.springify().damping(20).stiffness(220);

/** Space to leave under scrolling content so the last row clears the dock. */
export function useDockClearance() {
    const insets = useSafeAreaInsets();
    return insets.bottom + DOCK_MARGIN + DOCK_HEIGHT + 24;
}

interface QuickActionDockProps {
    searchActive: boolean;
    query: string;
    onQueryChange: (text: string) => void;
    onSearchStart: () => void;
    onSearchEnd: () => void;
    onCreate: () => void;
    onJoin: () => void;
    onCamera: () => void;
}

/**
 * Floating bottom dock, within thumb reach: search, create/join and camera.
 * Tapping search turns the pill into a live search field that rides above the
 * keyboard; the other actions step aside until search is closed.
 */
export function QuickActionDock({
    searchActive,
    query,
    onQueryChange,
    onSearchStart,
    onSearchEnd,
    onCreate,
    onJoin,
    onCamera,
}: QuickActionDockProps) {
    const { colors } = useAppTheme();
    const insets = useSafeAreaInsets();
    const { width } = useWindowDimensions();
    const inputRef = useRef<TextInput>(null);

    return (
        <KeyboardStickyView
            offset={{ closed: 0, opened: insets.bottom + DOCK_MARGIN - 8 }}
            style={[
                styles.container,
                // Centered and capped on tablets so the dock stays a compact, reachable cluster.
                { bottom: insets.bottom + DOCK_MARGIN, width: Math.min(width - 32, DOCK_MAX_WIDTH) },
            ]}
            pointerEvents="box-none"
        >
            <Animated.View layout={transition} style={styles.searchSlot}>
                {searchActive ? (
                    <GlassPanel style={[styles.pill, styles.outlined, { borderColor: colors.border }]}>
                        <PlatformIcon name="magnifier" size={18} color={colors.caption} />
                        <TextInput
                            ref={inputRef}
                            testID="album-search-input"
                            autoFocus
                            value={query}
                            onChangeText={onQueryChange}
                            placeholder="Search albums"
                            placeholderTextColor={colors.caption}
                            selectionColor={colors.primary}
                            returnKeyType="search"
                            autoCorrect={false}
                            autoCapitalize="none"
                            clearButtonMode="while-editing"
                            accessibilityLabel="Search albums"
                            style={[styles.input, { color: colors.text }]}
                        />
                        {Platform.OS !== "ios" && query ? (
                            <Pressable
                                accessibilityRole="button"
                                accessibilityLabel="Clear search"
                                hitSlop={10}
                                onPress={() => {
                                    onQueryChange("");
                                    inputRef.current?.focus();
                                }}
                            >
                                <PlatformIcon name="cancel" size={18} color={colors.caption} />
                            </Pressable>
                        ) : null}
                    </GlassPanel>
                ) : (
                    <Pressable
                        testID="dock-search"
                        accessibilityRole="search"
                        accessibilityLabel="Search albums"
                        onPress={() => {
                            void Haptics.selectionAsync();
                            onSearchStart();
                        }}
                    >
                        <GlassPanel interactive style={[styles.pill, styles.outlined, { borderColor: colors.border }]}>
                            <PlatformIcon name="magnifier" size={18} color={colors.caption} />
                            <Text style={[styles.placeholder, { color: colors.caption }]} numberOfLines={1}>
                                Search albums
                            </Text>
                        </GlassPanel>
                    </Pressable>
                )}
            </Animated.View>

            {searchActive ? (
                <Animated.View key="close" entering={FadeIn.duration(150)} exiting={FadeOut.duration(100)}>
                    <DockButton testID="dock-close-search" icon="close" label="Close search" onPress={onSearchEnd} />
                </Animated.View>
            ) : (
                <Animated.View
                    key="actions"
                    entering={FadeIn.duration(180)}
                    exiting={FadeOut.duration(100)}
                    style={styles.actions}
                >
                    <MenuView
                        testID="dock-add"
                        actions={addMenuActions()}
                        onPressAction={({ nativeEvent }) => {
                            void Haptics.selectionAsync();
                            if (nativeEvent.event === "create") onCreate();
                            else if (nativeEvent.event === "join") onJoin();
                        }}
                    >
                        {/* The native menu owns the tap; this is only its label. */}
                        <View accessible accessibilityRole="button" accessibilityLabel="Create or join an album">
                            <GlassPanel style={[styles.circle, { borderColor: colors.border }, styles.outlined]}>
                                <PlatformIcon name="add" size={22} color={colors.text} />
                            </GlassPanel>
                        </View>
                    </MenuView>
                    <DockButton testID="dock-camera" icon="cameraFill" label="Open camera" onPress={onCamera} primary />
                </Animated.View>
            )}
        </KeyboardStickyView>
    );
}

function DockButton({
    icon,
    label,
    onPress,
    primary = false,
    testID,
}: {
    icon: PlatformIconName;
    label: string;
    onPress: () => void;
    primary?: boolean;
    testID?: string;
}) {
    const { colors } = useAppTheme();

    return (
        <Pressable
            testID={testID}
            accessibilityRole="button"
            accessibilityLabel={label}
            onPress={() => {
                void Haptics.impactAsync(
                    primary ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light,
                );
                onPress();
            }}
            style={({ pressed }) => [pressed && styles.pressed]}
        >
            {primary ? (
                // Solid brand fill: tinted glass washes out over light content.
                <View style={[styles.circle, styles.primaryCircle, { backgroundColor: colors.primary }]}>
                    <PlatformIcon name={icon} size={24} color="#FFFFFF" />
                </View>
            ) : (
                <GlassPanel interactive style={[styles.circle, { borderColor: colors.border }, styles.outlined]}>
                    <PlatformIcon name={icon} size={22} color={colors.text} />
                </GlassPanel>
            )}
        </Pressable>
    );
}

const styles = StyleSheet.create({
    container: {
        position: "absolute",
        alignSelf: "center",
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
    },
    searchSlot: {
        flex: 1,
    },
    pill: {
        height: DOCK_HEIGHT,
        borderRadius: DOCK_HEIGHT / 2,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        paddingHorizontal: 20,
    },
    placeholder: {
        flex: 1,
        fontSize: 16,
        fontWeight: "500",
    },
    input: {
        flex: 1,
        height: "100%",
        fontSize: 16,
    },
    actions: {
        flexDirection: "row",
        gap: 10,
    },
    circle: {
        width: DOCK_HEIGHT,
        height: DOCK_HEIGHT,
        borderRadius: DOCK_HEIGHT / 2,
        alignItems: "center",
        justifyContent: "center",
    },
    primaryCircle: {
        // shadowColor: "#09ADA9",
        // shadowOpacity: 0.45,
        // shadowRadius: 12,
        // shadowOffset: { width: 0, height: 4 },
        // elevation: 6,
    },
    outlined: {
        borderWidth: StyleSheet.hairlineWidth,
    },
    pressed: {
        opacity: 0.75,
        transform: [{ scale: 0.95 }],
    },
});

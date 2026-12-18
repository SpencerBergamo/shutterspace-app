import { ControlCircle } from "@/src/components/Camera/camera-control-button";
import PlatformIcon from "@/src/components/PlatformIcon/platform-icon";
import type { PlatformIconName } from "@/src/components/PlatformIcon/platform-icon.types";
import { LIKE_EMOJI } from "@shutterspace/backend/types/Reaction";
import * as Haptics from "expo-haptics";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

const HEART_RED = "#FF2D55";

/** Count pill on a viewer button's corner; hidden at zero. */
function Badge({ count }: { count: number }) {
    if (count <= 0) return null;
    return (
        <View style={styles.badge} pointerEvents="none">
            <Text style={styles.badgeText}>{count > 99 ? "99+" : count}</Text>
        </View>
    );
}

/** Glass circle with an icon (or custom content) and an optional count badge. */
export function ViewerCircle({ icon, children, badge = 0 }: { icon?: PlatformIconName; children?: ReactNode; badge?: number }) {
    return (
        <View>
            <ControlCircle>{children ?? (icon ? <PlatformIcon name={icon} size={22} color="#fff" /> : null)}</ControlCircle>
            <Badge count={badge} />
        </View>
    );
}

interface ViewerButtonProps {
    icon: PlatformIconName;
    accessibilityLabel: string;
    onPress: () => void;
    badge?: number;
    testID?: string;
}

export function ViewerButton({ icon, accessibilityLabel, onPress, badge, testID }: ViewerButtonProps) {
    return (
        <Pressable
            testID={testID}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel}
            hitSlop={6}
            onPress={() => {
                void Haptics.selectionAsync();
                onPress();
            }}
            style={({ pressed }) => pressed && { opacity: 0.7 }}
        >
            <ViewerCircle icon={icon} badge={badge} />
        </Pressable>
    );
}

interface HeartButtonProps {
    /** Your reaction, if any. */
    mine: string | null;
    total: number;
    onPress: () => void;
    onLongPress: () => void;
    /** Shows the count only, e.g. while the album awaits deletion. */
    disabled?: boolean;
}

/**
 * Tap to like (❤️) or take your reaction back; hold for the reaction bar.
 * Shows a filled heart when you liked it, or your emoji when you reacted with another.
 */
export function HeartButton({ mine, total, onPress, onLongPress, disabled = false }: HeartButtonProps) {
    const liked = mine === LIKE_EMOJI;
    const label = mine === null ? "Like" : liked ? "Unlike" : `Remove your ${mine} reaction`;

    return (
        <Pressable
            testID="viewer-react"
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityHint="Hold for more reactions"
            accessibilityState={{ selected: mine !== null, disabled }}
            disabled={disabled}
            accessibilityActions={[{ name: "longpress", label: "More reactions" }]}
            onAccessibilityAction={({ nativeEvent }) => {
                if (nativeEvent.actionName === "longpress") onLongPress();
            }}
            hitSlop={6}
            delayLongPress={300}
            onPress={() => {
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                onPress();
            }}
            onLongPress={() => {
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                onLongPress();
            }}
            style={({ pressed }) => pressed && { opacity: 0.7 }}
        >
            <ViewerCircle badge={total}>
                {mine === null ? (
                    <PlatformIcon name="like" size={22} color="#fff" />
                ) : liked ? (
                    <PlatformIcon name="liked" size={22} color={HEART_RED} />
                ) : (
                    <Text style={styles.emoji}>{mine}</Text>
                )}
            </ViewerCircle>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    badge: {
        position: "absolute",
        top: -4,
        right: -6,
        minWidth: 20,
        height: 20,
        paddingHorizontal: 5,
        borderRadius: 10,
        backgroundColor: "#fff",
        alignItems: "center",
        justifyContent: "center",
    },
    badgeText: {
        color: "#000",
        fontSize: 12,
        fontWeight: "700",
        fontVariant: ["tabular-nums"],
    },
    emoji: {
        fontSize: 22,
    },
});

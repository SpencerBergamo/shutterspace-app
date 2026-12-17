import { ControlCircle } from "@/src/components/Camera/camera-control-button";
import PlatformIcon from "@/src/components/PlatformIcon/platform-icon";
import type { PlatformIconName } from "@/src/components/PlatformIcon/platform-icon.types";
import { MenuView, type MenuAction } from "@expo/ui/community/menu";
import { REACTION_EMOJIS } from "@shutterspace/backend/types/Reaction";
import * as Haptics from "expo-haptics";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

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

interface ReactionButtonProps {
    mine: string | null;
    counts: { emoji: string; count: number }[];
    total: number;
    onReact: (emoji: string | null) => void;
}

/**
 * Opens a native menu of reaction emoji (with how many people used each).
 * Picking your current reaction again, or "Remove Reaction", clears it.
 */
export function ReactionButton({ mine, counts, total, onReact }: ReactionButtonProps) {
    const countFor = (emoji: string) => counts.find((c) => c.emoji === emoji)?.count ?? 0;
    const actions: MenuAction[] = [
        {
            id: "emoji",
            title: "",
            displayInline: true,
            subactions: REACTION_EMOJIS.map((emoji) => {
                const count = countFor(emoji);
                return {
                    id: emoji,
                    title: count > 0 ? `${emoji}   ${count}` : emoji,
                    state: emoji === mine ? "on" : "off",
                };
            }),
        },
        {
            id: "remove",
            title: "Remove Reaction",
            attributes: { destructive: true, hidden: mine === null },
        },
    ];

    return (
        <MenuView
            title="React"
            actions={actions}
            testID="viewer-react"
            onPressAction={({ nativeEvent }) => {
                const id = nativeEvent.event;
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                if (id === "remove" || id === mine) onReact(null);
                else onReact(id);
            }}
        >
            <View accessible accessibilityRole="button" accessibilityLabel={mine ? `Your reaction: ${mine}. Change reaction` : "React"}>
                <ViewerCircle badge={total}>
                    {mine ? <Text style={styles.emoji}>{mine}</Text> : <PlatformIcon name="react" size={22} color="#fff" />}
                </ViewerCircle>
            </View>
        </MenuView>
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

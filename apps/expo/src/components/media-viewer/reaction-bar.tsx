import { GlassSurface } from "@/src/components/Camera/camera-control-button";
import PlatformIcon from "@/src/components/PlatformIcon/platform-icon";
import { QUICK_REACTIONS } from "@shutterspace/backend/types/Reaction";
import * as Haptics from "expo-haptics";
import { Pressable, StyleSheet, Text } from "react-native";
import Animated, { FadeOut, ZoomIn } from "react-native-reanimated";

interface ReactionBarProps {
    /** Your current reaction, highlighted; picking it again takes it back. */
    mine: string | null;
    onPick: (emoji: string | null) => void;
    /** "+": every other emoji. */
    onMore: () => void;
}

/** The quick reactions and "+", in a glass pill that pops up from the heart. */
export function ReactionBar({ mine, onPick, onMore }: ReactionBarProps) {
    return (
        <Animated.View
            entering={ZoomIn.duration(160)}
            exiting={FadeOut.duration(120)}
            style={styles.anchor}
            testID="reaction-bar"
        >
            <GlassSurface style={styles.pill}>
                {QUICK_REACTIONS.map((emoji) => {
                    const selected = emoji === mine;
                    return (
                        <Pressable
                            key={emoji}
                            accessibilityRole="button"
                            accessibilityLabel={selected ? `Remove your ${emoji} reaction` : `React with ${emoji}`}
                            accessibilityState={{ selected }}
                            hitSlop={4}
                            onPress={() => {
                                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                                onPick(selected ? null : emoji);
                            }}
                            style={({ pressed }) => [
                                styles.item,
                                selected && styles.selected,
                                pressed && { transform: [{ scale: 1.15 }] },
                            ]}
                        >
                            <Text style={styles.emoji}>{emoji}</Text>
                        </Pressable>
                    );
                })}
                <Pressable
                    testID="reaction-more"
                    accessibilityRole="button"
                    accessibilityLabel="More emoji"
                    hitSlop={4}
                    onPress={() => {
                        void Haptics.selectionAsync();
                        onMore();
                    }}
                    style={({ pressed }) => [styles.item, styles.more, pressed && { opacity: 0.6 }]}
                >
                    <PlatformIcon name="add" size={20} color="#fff" />
                </Pressable>
            </GlassSurface>
        </Animated.View>
    );
}

const ITEM = 40;

const styles = StyleSheet.create({
    // Sits right-aligned just above the bottom buttons.
    anchor: {
        position: "absolute",
        right: 0,
        bottom: "100%",
        marginBottom: 12,
        transformOrigin: "bottom right",
    },
    pill: {
        flexDirection: "row",
        alignItems: "center",
        gap: 2,
        padding: 6,
        borderRadius: 999,
    },
    item: {
        width: ITEM,
        height: ITEM,
        borderRadius: ITEM / 2,
        alignItems: "center",
        justifyContent: "center",
    },
    selected: {
        backgroundColor: "rgba(255,255,255,0.25)",
    },
    more: {
        backgroundColor: "rgba(255,255,255,0.15)",
    },
    emoji: {
        fontSize: 28,
    },
});

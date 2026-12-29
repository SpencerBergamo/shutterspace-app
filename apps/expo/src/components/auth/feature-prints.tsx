import PlatformIcon from "@/src/components/PlatformIcon/platform-icon";
import type { PlatformIconName } from "@/src/components/PlatformIcon/platform-icon.types";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { useEffect } from "react";
import { Text, View } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring } from "react-native-reanimated";

export type Feature = {
    title: string;
    description: string;
    icon: PlatformIconName;
    tone: "primary" | "secondary" | "tertiary";
};

export const FEATURES: Feature[] = [
    {
        title: "Start an album",
        description: "Make one for a trip, a party, or just because. It's where everyone's photos end up.",
        icon: "gallery",
        tone: "primary",
    },
    {
        title: "Invite your people",
        description: "Share a QR code so friends and family can drop in their favorite shots.",
        icon: "qrcode",
        tone: "secondary",
    },
    {
        title: "Relive it together",
        description: "Like and comment on every photo, and catch the moments you missed.",
        icon: "react",
        tone: "tertiary",
    },
];

/** An instant-print card: colored "photo" with the feature icon, title on the bottom strip. */
export function FeaturePrint({ feature, width }: { feature: Feature; width: number }) {
    const { colors, isDark } = useAppTheme();
    const frame = Math.round(width * 0.06);
    const iconSize = Math.round(width * 0.3);

    return (
        <View
            accessible
            accessibilityLabel={feature.title}
            style={{
                width,
                padding: frame,
                paddingBottom: 0,
                borderRadius: 6,
                borderCurve: "continuous",
                backgroundColor: isDark ? "#24282B" : "#FFFFFF",
                boxShadow: isDark
                    ? "0 10px 30px rgba(0, 0, 0, 0.5)"
                    : "0 1px 2px rgba(39, 25, 25, 0.08), 0 12px 28px rgba(39, 25, 25, 0.12)",
            }}
        >
            <View
                style={{
                    aspectRatio: 1,
                    borderRadius: 2,
                    backgroundColor: colors[feature.tone],
                    alignItems: "center",
                    justifyContent: "center",
                }}
            >
                <PlatformIcon name={feature.icon} size={iconSize} color="#FFFFFF" />
            </View>
            <View style={{ height: width * 0.28, justifyContent: "center" }}>
                <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    style={{ fontFamily: "SansitaOne", fontSize: Math.max(13, width * 0.085), color: colors.text, textAlign: "center" }}
                >
                    {feature.title}
                </Text>
            </View>
        </View>
    );
}

// One slot per feature, left to right.
const FAN = [
    { rotate: -9, x: -0.6, y: 0.06 },
    { rotate: -1.5, x: 0, y: 0 },
    { rotate: 8, x: 0.6, y: 0.08 },
];
// Draw order: left, right, then center on top.
const FAN_ORDER = [0, 2, 1] as const;

function FannedPrint({ feature, width, slot, index }: { feature: Feature; width: number; slot: (typeof FAN)[number]; index: number }) {
    const reduceMotion = useReducedMotion();
    const spread = useSharedValue(reduceMotion ? 1 : 0);

    useEffect(() => {
        if (reduceMotion) return;
        spread.value = withDelay(150 + index * 70, withSpring(1, { damping: 14, stiffness: 120 }));
    }, [reduceMotion, index, spread]);

    const style = useAnimatedStyle(() => ({
        transform: [
            { translateX: slot.x * width * spread.value },
            { translateY: slot.y * width * spread.value },
            { rotate: `${slot.rotate * spread.value}deg` },
        ],
    }));

    return (
        <Animated.View style={[{ position: "absolute" }, style]}>
            <FeaturePrint feature={feature} width={width} />
        </Animated.View>
    );
}

/** The three feature prints fanned out like a hand of photos; they deal out once on mount. */
export function FeaturePrintFan({ printWidth }: { printWidth: number }) {
    const printHeight = printWidth * (1 + 0.06 + 0.28);
    return (
        <View
            accessibilityRole="image"
            accessibilityLabel="Start an album, invite your people, relive it together"
            style={{
                width: printWidth * 2.4,
                height: printHeight * 1.18,
                alignItems: "center",
                justifyContent: "center",
            }}
        >
            {FAN_ORDER.map((i) => (
                <FannedPrint key={i} feature={FEATURES[i]} width={printWidth} slot={FAN[i]} index={i} />
            ))}
        </View>
    );
}

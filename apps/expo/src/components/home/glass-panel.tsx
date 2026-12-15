import { useAppTheme } from "@/src/context/AppThemeContext";
import { BlurView } from "expo-blur";
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from "expo-glass-effect";
import type { ReactNode } from "react";
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

export const liquidGlassEnabled =
    Platform.OS === "ios" && isLiquidGlassAvailable() && isGlassEffectAPIAvailable();

interface GlassPanelProps {
    children?: ReactNode;
    style?: StyleProp<ViewStyle>;
    /** Liquid Glass reacts to touches (iOS 26+). */
    interactive?: boolean;
    /** Brand-tinted glass for the primary action. */
    tintColor?: string;
}

/**
 * Floating chrome that follows the app theme: Liquid Glass on iOS 26+, a
 * system material blur on older iOS, and an opaque raised surface on Android
 * (where blur is costly and inconsistent).
 */
export function GlassPanel({ children, style, interactive = false, tintColor }: GlassPanelProps) {
    const { colors, isDark } = useAppTheme();

    if (liquidGlassEnabled) {
        return (
            <GlassView
                style={[styles.base, style]}
                glassEffectStyle="regular"
                colorScheme={isDark ? "dark" : "light"}
                tintColor={tintColor}
                isInteractive={interactive}
            >
                {children}
            </GlassView>
        );
    }

    if (Platform.OS === "ios") {
        return (
            <BlurView
                style={[styles.base, style]}
                intensity={80}
                tint={isDark ? "systemChromeMaterialDark" : "systemChromeMaterialLight"}
            >
                {tintColor ? <View style={[StyleSheet.absoluteFill, { backgroundColor: tintColor }]} /> : null}
                {children}
            </BlurView>
        );
    }

    return (
        <View
            style={[
                styles.base,
                styles.raised,
                { backgroundColor: tintColor ?? colors.surface, borderColor: colors.border },
                style,
            ]}
        >
            {children}
        </View>
    );
}

const styles = StyleSheet.create({
    base: {
        overflow: "hidden",
    },
    raised: {
        borderWidth: StyleSheet.hairlineWidth,
        elevation: 6,
    },
});

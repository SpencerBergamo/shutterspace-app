import PlatformIcon from "@/src/components/PlatformIcon/platform-icon";
import { useAppTheme } from "@/src/context/AppThemeContext";
import * as Haptics from "expo-haptics";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SHEET_ICON_BUTTON_SIZE } from "./sheet-metrics";

/** The round back button sheets use to return from a detail page. */
export function SheetBackButton({ onPress, label = "Back" }: { onPress: () => void; label?: string }) {
    const { colors } = useAppTheme();
    return (
        <Pressable
            testID="sheet-back"
            accessibilityRole="button"
            accessibilityLabel={label}
            hitSlop={8}
            onPress={() => {
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                onPress();
            }}
            style={({ pressed }) => [styles.iconButton, { backgroundColor: colors.grey2 }, pressed && { opacity: 0.7 }]}
        >
            <PlatformIcon name="chevronLeft" size={20} color={colors.text} />
        </Pressable>
    );
}

/**
 * A sheet's title row: an optional round button on the left and the title
 * centred, clear of it on both sides. Sits at the top of the sheet's content.
 */
export function SheetHeader({ title, leading }: { title: string; leading?: ReactNode }) {
    const { colors } = useAppTheme();
    return (
        <View style={styles.row}>
            <View style={styles.leading}>{leading}</View>
            <Text accessibilityRole="header" numberOfLines={1} style={[styles.title, { color: colors.text }]}>
                {title}
            </Text>
            {/* Mirrors the leading slot so the title stays centred. */}
            <View style={styles.leading} />
        </View>
    );
}

const styles = StyleSheet.create({
    row: {
        height: SHEET_ICON_BUTTON_SIZE,
        flexDirection: "row",
        alignItems: "center",
    },
    leading: {
        width: SHEET_ICON_BUTTON_SIZE,
    },
    title: {
        flex: 1,
        textAlign: "center",
        fontSize: 20,
        fontWeight: "800",
        letterSpacing: -0.4,
    },
    iconButton: {
        width: SHEET_ICON_BUTTON_SIZE,
        height: SHEET_ICON_BUTTON_SIZE,
        borderRadius: SHEET_ICON_BUTTON_SIZE / 2,
        alignItems: "center",
        justifyContent: "center",
    },
});

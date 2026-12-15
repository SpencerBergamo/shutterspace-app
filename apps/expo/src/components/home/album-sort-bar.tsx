import PlatformIcon from "@/src/components/PlatformIcon/platform-icon";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { ALBUM_SORT_OPTIONS, type AlbumSortOption } from "@/src/lib/albumSort";
import type { AlbumLayout } from "@/src/store/useHomePreferences";
import { useActionSheet } from "@expo/react-native-action-sheet";
import * as Haptics from "expo-haptics";
import { Pressable, StyleSheet, Text, View } from "react-native";

interface AlbumSortBarProps {
    title: string;
    count: number;
    sortBy: AlbumSortOption;
    onSortChange: (sortBy: AlbumSortOption) => void;
    layout: AlbumLayout;
    onToggleLayout: () => void;
}

const SORT_MENU_LABELS: Record<AlbumSortOption, string> = {
    updated: "Recently updated",
    name: "Name (A–Z)",
    created: "Newest first",
};

/** One-line section heading; sort lives behind a small menu so it costs no extra row. */
export function AlbumSortBar({ title, count, sortBy, onSortChange, layout, onToggleLayout }: AlbumSortBarProps) {
    const { colors, isDark } = useAppTheme();
    const { showActionSheetWithOptions } = useActionSheet();
    const current = ALBUM_SORT_OPTIONS.find((option) => option.value === sortBy) ?? ALBUM_SORT_OPTIONS[0];

    const openSortMenu = () => {
        void Haptics.selectionAsync();
        const options = ALBUM_SORT_OPTIONS.map((option) =>
            option.value === sortBy ? `✓  ${SORT_MENU_LABELS[option.value]}` : SORT_MENU_LABELS[option.value],
        );
        showActionSheetWithOptions(
            {
                title: "Sort albums",
                options: [...options, "Cancel"],
                cancelButtonIndex: options.length,
                userInterfaceStyle: isDark ? "dark" : "light",
            },
            (index) => {
                const choice = index === undefined ? undefined : ALBUM_SORT_OPTIONS[index];
                if (choice && choice.value !== sortBy) onSortChange(choice.value);
            },
        );
    };

    return (
        <View style={styles.row}>
            <View style={styles.heading}>
                <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
                <Text style={[styles.count, { color: colors.caption }]}>{count}</Text>
            </View>

            <Pressable
                testID="sort-menu"
                accessibilityRole="button"
                accessibilityLabel={`Sort: ${SORT_MENU_LABELS[current.value]}`}
                accessibilityHint="Changes how albums are ordered"
                hitSlop={8}
                onPress={openSortMenu}
                style={({ pressed }) => [styles.control, pressed && styles.pressed]}
            >
                <PlatformIcon name="sort" size={14} color={colors.primary} />
                <Text style={[styles.controlText, { color: colors.primary }]}>{current.label}</Text>
            </Pressable>

            <Pressable
                testID="toggle-layout"
                accessibilityRole="button"
                accessibilityLabel={layout === "grid" ? "Show as list" : "Show as grid"}
                hitSlop={8}
                onPress={() => {
                    void Haptics.selectionAsync();
                    onToggleLayout();
                }}
                style={({ pressed }) => [styles.control, pressed && styles.pressed]}
            >
                <PlatformIcon name={layout === "grid" ? "list" : "grid2x2"} size={18} color={colors.primary} />
            </Pressable>
        </View>
    );
}

const styles = StyleSheet.create({
    row: {
        flexDirection: "row",
        alignItems: "center",
        gap: 16,
        marginBottom: 12,
    },
    heading: {
        flex: 1,
        flexDirection: "row",
        alignItems: "baseline",
        gap: 6,
    },
    title: {
        fontSize: 20,
        fontWeight: "700",
        letterSpacing: -0.3,
    },
    count: {
        fontSize: 15,
        fontWeight: "600",
        fontVariant: ["tabular-nums"],
    },
    control: {
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        paddingVertical: 4,
    },
    controlText: {
        fontSize: 15,
        fontWeight: "600",
    },
    pressed: {
        opacity: 0.5,
    },
});

import PlatformIcon from "@/src/components/PlatformIcon/platform-icon";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { ALBUM_SORT_OPTIONS, type AlbumSortOption } from "@/src/lib/albumSort";
import type { AlbumLayout } from "@/src/store/useHomePreferences";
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

/** Section heading with sort chips and a grid/list switch. */
export function AlbumSortBar({ title, count, sortBy, onSortChange, layout, onToggleLayout }: AlbumSortBarProps) {
    const { colors } = useAppTheme();

    return (
        <View style={styles.container}>
            <View style={styles.headingRow}>
                <Text style={[styles.heading, { color: colors.text }]}>{title}</Text>
                <Text style={[styles.count, { color: colors.caption }]}>{count}</Text>
            </View>

            <View style={styles.controlsRow}>
                <View
                    accessibilityRole="radiogroup"
                    accessibilityLabel="Sort albums"
                    style={[styles.segmented, { backgroundColor: colors.grey2 }]}
                >
                    {ALBUM_SORT_OPTIONS.map((option) => {
                        const selected = option.value === sortBy;
                        return (
                            <Pressable
                                key={option.value}
                                testID={`sort-${option.value}`}
                                accessibilityRole="radio"
                                accessibilityState={{ selected }}
                                accessibilityLabel={sortAccessibilityLabel(option.value)}
                                onPress={() => {
                                    if (selected) return;
                                    void Haptics.selectionAsync();
                                    onSortChange(option.value);
                                }}
                                style={[
                                    styles.segment,
                                    selected && [styles.segmentSelected, { backgroundColor: colors.surface }],
                                ]}
                            >
                                <Text
                                    style={[
                                        styles.segmentText,
                                        { color: selected ? colors.text : colors.caption },
                                        selected && styles.segmentTextSelected,
                                    ]}
                                >
                                    {option.label}
                                </Text>
                            </Pressable>
                        );
                    })}
                </View>

                <Pressable
                    testID="toggle-layout"
                    accessibilityRole="button"
                    accessibilityLabel={layout === "grid" ? "Show as list" : "Show as grid"}
                    hitSlop={8}
                    onPress={() => {
                        void Haptics.selectionAsync();
                        onToggleLayout();
                    }}
                    style={({ pressed }) => [
                        styles.layoutButton,
                        { backgroundColor: colors.grey2 },
                        pressed && { opacity: 0.6 },
                    ]}
                >
                    <PlatformIcon name={layout === "grid" ? "list" : "grid2x2"} size={18} color={colors.text} />
                </Pressable>
            </View>
        </View>
    );
}

function sortAccessibilityLabel(option: AlbumSortOption) {
    switch (option) {
        case "updated":
            return "Sort by recent activity";
        case "name":
            return "Sort by name";
        case "created":
            return "Sort by newest";
    }
}

const styles = StyleSheet.create({
    container: {
        gap: 12,
        marginBottom: 16,
    },
    headingRow: {
        flexDirection: "row",
        alignItems: "baseline",
        gap: 8,
    },
    heading: {
        fontSize: 22,
        fontWeight: "700",
        letterSpacing: -0.4,
    },
    count: {
        fontSize: 17,
        fontWeight: "600",
        fontVariant: ["tabular-nums"],
    },
    controlsRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
    },
    segmented: {
        flex: 1,
        flexDirection: "row",
        padding: 3,
        borderRadius: 999,
    },
    segment: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        paddingVertical: 8,
        borderRadius: 999,
    },
    segmentSelected: {
        shadowColor: "#000",
        shadowOpacity: 0.12,
        shadowRadius: 4,
        shadowOffset: { width: 0, height: 1 },
        elevation: 2,
    },
    segmentText: {
        fontSize: 14,
        fontWeight: "500",
    },
    segmentTextSelected: {
        fontWeight: "700",
    },
    layoutButton: {
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: "center",
        justifyContent: "center",
    },
});

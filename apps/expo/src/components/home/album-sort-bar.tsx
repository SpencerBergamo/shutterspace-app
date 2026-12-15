import PlatformIcon from "@/src/components/PlatformIcon/platform-icon";
import { toolbarIcon } from "@/src/components/PlatformIcon/toolbar-icon";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { ALBUM_SORT_OPTIONS, isAlbumSortOption, type AlbumSortOption } from "@/src/lib/albumSort";
import type { AlbumLayout } from "@/src/store/useHomePreferences";
import { MenuView, type MenuAction } from "@expo/ui/community/menu";
import * as Haptics from "expo-haptics";
import { StyleSheet, Text, View } from "react-native";

interface AlbumSortBarProps {
    title: string;
    count: number;
    sortBy: AlbumSortOption;
    onSortChange: (sortBy: AlbumSortOption) => void;
    layout: AlbumLayout;
    onLayoutChange: (layout: AlbumLayout) => void;
}

const SORT_MENU: Record<AlbumSortOption, { title: string; icon: Parameters<typeof toolbarIcon>[0] }> = {
    updated: { title: "Recently Updated", icon: "clock" },
    name: { title: "Name", icon: "textformat" },
    created: { title: "Date Created", icon: "calendar" },
};

const LAYOUT_ACTION_PREFIX = "layout:";

/**
 * One-line section heading with a native pull-down (SwiftUI `Menu` on iOS,
 * Material `DropdownMenu` on Android) for sort order and grid/list view.
 */
export function AlbumSortBar({ title, count, sortBy, onSortChange, layout, onLayoutChange }: AlbumSortBarProps) {
    const { colors } = useAppTheme();
    const current = ALBUM_SORT_OPTIONS.find((option) => option.value === sortBy) ?? ALBUM_SORT_OPTIONS[0];

    const actions: MenuAction[] = [
        {
            id: "sort",
            title: "Sort By",
            displayInline: true,
            subactions: ALBUM_SORT_OPTIONS.map((option) => ({
                id: option.value,
                title: SORT_MENU[option.value].title,
                image: toolbarIcon(SORT_MENU[option.value].icon),
                state: option.value === sortBy ? "on" : "off",
            })),
        },
        {
            id: "view",
            title: "View As",
            displayInline: true,
            subactions: [
                {
                    id: `${LAYOUT_ACTION_PREFIX}grid`,
                    title: "Grid",
                    image: toolbarIcon("grid2x2"),
                    state: layout === "grid" ? "on" : "off",
                },
                {
                    id: `${LAYOUT_ACTION_PREFIX}list`,
                    title: "List",
                    image: toolbarIcon("list"),
                    state: layout === "list" ? "on" : "off",
                },
            ],
        },
    ];

    const handleAction = (id: string) => {
        if (id.startsWith(LAYOUT_ACTION_PREFIX)) {
            const next = id.slice(LAYOUT_ACTION_PREFIX.length);
            if ((next === "grid" || next === "list") && next !== layout) {
                void Haptics.selectionAsync();
                onLayoutChange(next);
            }
            return;
        }
        if (isAlbumSortOption(id) && id !== sortBy) {
            void Haptics.selectionAsync();
            onSortChange(id);
        }
    };

    return (
        <View style={styles.row}>
            <View style={styles.heading}>
                <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
                <Text style={[styles.count, { color: colors.caption }]}>{count}</Text>
            </View>

            <MenuView
                testID="sort-menu"
                actions={actions}
                onPressAction={({ nativeEvent }) => handleAction(nativeEvent.event)}
            >
                {/* The native menu owns the tap; this is only the label it draws. */}
                <View
                    accessible
                    accessibilityRole="button"
                    accessibilityLabel={`Sort and view options. Sorted by ${SORT_MENU[current.value].title}`}
                    style={styles.trigger}
                >
                    <PlatformIcon name="sort" size={14} color={colors.primary} />
                    <Text style={[styles.triggerText, { color: colors.primary }]}>{current.label}</Text>
                    <PlatformIcon name={layout === "grid" ? "grid2x2" : "list"} size={15} color={colors.primary} />
                </View>
            </MenuView>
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
    trigger: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        paddingVertical: 6,
        paddingLeft: 8,
    },
    triggerText: {
        fontSize: 15,
        fontWeight: "600",
    },
});

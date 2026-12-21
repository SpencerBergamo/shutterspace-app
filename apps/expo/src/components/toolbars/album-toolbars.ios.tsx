import { toolbarIcon } from "@/src/components/PlatformIcon/toolbar-icon";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { Stack } from "expo-router";
import type { AlbumBottomToolbarProps, AlbumHeaderToolbarProps } from "./album-toolbars.types";

/** Trailing header items: sort, and the album's about sheet. Glass buttons tint themselves, so `tintColor` is unused. */
export function AlbumHeaderToolbar({ onShowInfo }: AlbumHeaderToolbarProps) {
    return (
        <Stack.Toolbar placement="right">

            {/* Sort By */}
            <Stack.Toolbar.Menu icon={toolbarIcon("filter")} inline title="Sort By">
                <Stack.Toolbar.MenuAction icon="camera" onPress={() => { }}>
                    Captured
                </Stack.Toolbar.MenuAction>
                <Stack.Toolbar.MenuAction icon="clock" onPress={() => { }}>
                    Added
                </Stack.Toolbar.MenuAction>
            </Stack.Toolbar.Menu>

            <Stack.Toolbar.Button
                icon={toolbarIcon("info")}
                accessibilityLabel="Album Info"
                onPress={onShowInfo}
            />
        </Stack.Toolbar>
    );
}

/** The album's main action, a prominent + trailing in a UIToolbar. */
export function AlbumBottomToolbar({ canAdd, onAdd }: AlbumBottomToolbarProps) {
    const { colors } = useAppTheme();

    return (
        <Stack.Toolbar placement="bottom">
            <Stack.Toolbar.Spacer />
            <Stack.Toolbar.Button
                icon={toolbarIcon("add")}
                accessibilityLabel="Add Photos and Videos"
                variant="prominent"
                tintColor={colors.primary}
                hidden={!canAdd}
                onPress={onAdd}
            />
        </Stack.Toolbar>
    );
}

/** Space under the grid's last row; the UIToolbar insets the scroll view by itself. */
export function useAlbumBottomClearance() {
    return 32;
}

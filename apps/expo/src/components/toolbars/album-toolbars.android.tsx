import { toolbarIcon } from "@/src/components/PlatformIcon/toolbar-icon";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { Stack } from "expo-router";
import { ToolbarColorsProvider, ToolbarMenu, ToolbarMenuItem } from "./android/toolbar-items";
import { Fab } from "./android/fab";
import { useFabClearance } from "./android/use-fab-clearance";
import type { AlbumBottomToolbarProps, AlbumHeaderToolbarProps } from "./album-toolbars.types";

/**
 * Trailing top app bar actions: sort, and the album's about sheet.
 *
 * The sort menu is the Compose `ToolbarMenu`, not `Stack.Toolbar.Menu`: that one
 * takes its menu colors from the header, which is transparent over the cover,
 * so its items would be white text on nothing.
 */
export function AlbumHeaderToolbar({ onShowInfo, tintColor }: AlbumHeaderToolbarProps) {
    const { colors } = useAppTheme();

    return (
        <Stack.Toolbar placement="right" tintColor={tintColor}>
            <ToolbarColorsProvider tint={colors.text} background={colors.surface}>
                <ToolbarMenu icon="filter" label="Sort by" tintColor={tintColor}>
                    <ToolbarMenuItem icon="camera" onPress={() => { }}>Captured</ToolbarMenuItem>
                    <ToolbarMenuItem icon="clock" onPress={() => { }}>Added</ToolbarMenuItem>
                </ToolbarMenu>
            </ToolbarColorsProvider>

            <Stack.Toolbar.Button
                icon={toolbarIcon("info")}
                accessibilityLabel="Album Info"
                onPress={onShowInfo}
            />
        </Stack.Toolbar>
    );
}

/**
 * The album's bottom actions as Material FABs: the camera on the left, the teal +
 * (add photos and videos) on the right. Not `Stack.Toolbar placement="bottom"`:
 * its full-screen Android host would block taps on the grid.
 */
export function AlbumBottomToolbar({ canAdd, onAdd, onCamera }: AlbumBottomToolbarProps) {
    if (!canAdd) return null;
    return (
        <>
            <Fab side="start" tone="surface" icon="camera" accessibilityLabel="Open camera" onPress={onCamera} />
            <Fab side="end" icon="add" accessibilityLabel="Add Photos and Videos" onPress={onAdd} />
        </>
    );
}

/** Space under the grid's last row, so it scrolls clear of the FABs. */
export const useAlbumBottomClearance = useFabClearance;

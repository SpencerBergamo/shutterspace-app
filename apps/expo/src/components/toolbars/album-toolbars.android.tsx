import { toolbarIcon } from "@/src/components/PlatformIcon/toolbar-icon";
import { useAppTheme } from "@/src/context/AppThemeContext";
import {
    FAVORITES_COMING_SOON,
    GALLERY_LAYOUT_MENU,
    GALLERY_LAYOUTS,
    MEDIA_VIEW_MENU,
    MEDIA_VIEWS,
} from "@/src/lib/albumMediaView";
import { HorizontalDivider } from "@expo/ui/jetpack-compose";
import { Stack } from "expo-router";
import { ToolbarColorsProvider, ToolbarMenu, ToolbarMenuItem } from "./android/toolbar-items";
import { Fab } from "./android/fab";
import { useFabClearance } from "./android/use-fab-clearance";
import type { AlbumBottomToolbarProps, AlbumHeaderToolbarProps } from "./album-toolbars.types";

/**
 * Trailing top app bar actions: one menu for filter and (phones) layout, and the album's about sheet.
 *
 * The menus are the Compose `ToolbarMenu`, not `Stack.Toolbar.Menu`: that one takes
 * its menu colors from the header, which is transparent here, so its items would be
 * drawn on nothing.
 */
export function AlbumHeaderToolbar({ onShowInfo, tintColor, view, onViewChange, layout, onLayoutChange }: AlbumHeaderToolbarProps) {
    const { colors } = useAppTheme();

    return (
        <Stack.Toolbar placement="right" tintColor={tintColor}>
            <ToolbarColorsProvider tint={colors.text} background={colors.surface}>
                <ToolbarMenu
                    icon="filter"
                    label={`Filter and layout options. Showing ${MEDIA_VIEW_MENU[view].title}`}
                    tintColor={tintColor}
                >
                    {MEDIA_VIEWS.map((option) => (
                        <ToolbarMenuItem
                            key={option}
                            icon={MEDIA_VIEW_MENU[option].icon}
                            selected={option === view}
                            onPress={() => option !== view && onViewChange(option)}
                        >
                            {MEDIA_VIEW_MENU[option].title}
                        </ToolbarMenuItem>
                    ))}
                    <ToolbarMenuItem icon={FAVORITES_COMING_SOON.icon} disabled onPress={() => { }}>
                        {`${FAVORITES_COMING_SOON.title} (${FAVORITES_COMING_SOON.subtitle})`}
                    </ToolbarMenuItem>

                    {/* Phones only; tablets always use 5 columns. */}
                    {layout && onLayoutChange ? (
                        <>
                            <HorizontalDivider />
                            {GALLERY_LAYOUTS.map((option) => (
                                <ToolbarMenuItem
                                    key={option}
                                    icon={GALLERY_LAYOUT_MENU[option].icon}
                                    selected={option === layout}
                                    onPress={() => option !== layout && onLayoutChange(option)}
                                >
                                    {GALLERY_LAYOUT_MENU[option].title}
                                </ToolbarMenuItem>
                            ))}
                        </>
                    ) : null}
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

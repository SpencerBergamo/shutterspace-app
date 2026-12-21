import { toolbarIcon } from "@/src/components/PlatformIcon/toolbar-icon";
import { useAppTheme } from "@/src/context/AppThemeContext";
import {
    FAVORITES_COMING_SOON,
    GALLERY_LAYOUT_MENU,
    GALLERY_LAYOUTS,
    MEDIA_VIEW_MENU,
    MEDIA_VIEWS,
} from "@/src/lib/albumMediaView";
import * as Haptics from "expo-haptics";
import { Stack } from "expo-router";
import type { AlbumBottomToolbarProps, AlbumHeaderToolbarProps } from "./album-toolbars.types";

/**
 * Trailing header items: one menu for filter and (phones) layout, and the album's about sheet.
 * Glass buttons tint themselves, so `tintColor` is unused.
 */
export function AlbumHeaderToolbar({ onShowInfo, view, onViewChange, layout, onLayoutChange }: AlbumHeaderToolbarProps) {
    return (
        <Stack.Toolbar placement="right">

            {/* Filter & layout */}
            <Stack.Toolbar.Menu
                icon={toolbarIcon("filter")}
                accessibilityLabel={`Filter and layout options. Showing ${MEDIA_VIEW_MENU[view].title}`}
            >
                <Stack.Toolbar.Menu inline title="Show">
                    {MEDIA_VIEWS.map((option) => (
                        <Stack.Toolbar.MenuAction
                            key={option}
                            icon={toolbarIcon(MEDIA_VIEW_MENU[option].icon)}
                            isOn={option === view}
                            onPress={() => {
                                if (option === view) return;
                                void Haptics.selectionAsync();
                                onViewChange(option);
                            }}
                        >
                            {MEDIA_VIEW_MENU[option].title}
                        </Stack.Toolbar.MenuAction>
                    ))}
                    <Stack.Toolbar.MenuAction
                        icon={toolbarIcon(FAVORITES_COMING_SOON.icon)}
                        subtitle={FAVORITES_COMING_SOON.subtitle}
                        disabled
                        onPress={() => { }}
                    >
                        {FAVORITES_COMING_SOON.title}
                    </Stack.Toolbar.MenuAction>
                </Stack.Toolbar.Menu>

                {/* Phones only; tablets always use 5 columns. */}
                {layout && onLayoutChange ? (
                    <Stack.Toolbar.Menu inline title="View As">
                        {GALLERY_LAYOUTS.map((option) => (
                            <Stack.Toolbar.MenuAction
                                key={option}
                                icon={toolbarIcon(GALLERY_LAYOUT_MENU[option].icon)}
                                isOn={option === layout}
                                onPress={() => {
                                    if (option === layout) return;
                                    void Haptics.selectionAsync();
                                    onLayoutChange(option);
                                }}
                            >
                                {GALLERY_LAYOUT_MENU[option].title}
                            </Stack.Toolbar.MenuAction>
                        ))}
                    </Stack.Toolbar.Menu>
                ) : null}
            </Stack.Toolbar.Menu>

            <Stack.Toolbar.Button
                icon={toolbarIcon("info")}
                accessibilityLabel="Album Info"
                onPress={onShowInfo}
            />
        </Stack.Toolbar>
    );
}

/**
 * The album's main action, a prominent + trailing in a UIToolbar. On iPad a camera
 * button sits beside it, since there's no upload sheet to reach the camera from.
 */
export function AlbumBottomToolbar({ canAdd, onAdd, onCamera, showCamera = false }: AlbumBottomToolbarProps) {
    const { colors } = useAppTheme();

    return (
        <Stack.Toolbar placement="bottom">
            <Stack.Toolbar.Spacer />
            <Stack.Toolbar.Button
                icon={toolbarIcon("camera")}
                accessibilityLabel="Open Camera"
                hidden={!canAdd || !showCamera}
                onPress={onCamera}
            />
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

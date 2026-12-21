import { toolbarIcon } from "@/src/components/PlatformIcon/toolbar-icon";
import { Stack } from "expo-router";
import type { AlbumHeaderToolbarProps } from "./album-toolbars.types";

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

import { toolbarIcon } from "@/src/components/PlatformIcon/toolbar-icon";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { Stack } from "expo-router";
import { HeaderTextButton } from "./android/header-text-button";
import type { CameraToolbarsProps } from "./camera-toolbars.types";

/** Plain Material icons over the black viewfinder need to be white to show. */
const ON_VIEWFINDER = "#FFFFFF";

/**
 * Camera top app bar: Close (or a Discard text button while reviewing) leading;
 * the "Save to" album menu and the save ✓ trailing. Android toolbar menus can't
 * show a text trigger, so the album picker is a folder icon and the chosen
 * album is the checked item in its menu.
 */
export function CameraToolbars({
    reviewing,
    onExit,
    onDiscard,
    onSave,
    albums,
    selectedAlbum,
    albumsStatus,
    albumPickerDisabled,
    onSelectAlbum,
    onLoadMoreAlbums,
    onCreateAlbum,
}: CameraToolbarsProps) {
    const { colors } = useAppTheme();

    return (
        <>
            <Stack.Toolbar placement="left" tintColor={ON_VIEWFINDER}>
                {reviewing ? (
                    <HeaderTextButton key="discard" label="Discard" color={ON_VIEWFINDER} onPress={onDiscard} />
                ) : (
                    <Stack.Toolbar.Button
                        key="close"
                        icon={toolbarIcon("close")}
                        accessibilityLabel="Close camera"
                        onPress={onExit}
                    />
                )}
            </Stack.Toolbar>

            <Stack.Toolbar placement="right" tintColor={ON_VIEWFINDER}>
                <Stack.Toolbar.Menu
                    title={albumsStatus === "LoadingFirstPage" ? "Loading albums…" : "Save to"}
                    icon={toolbarIcon("move")}
                    accessibilityLabel={
                        selectedAlbum ? `Saving to ${selectedAlbum.title}. Change album` : "Choose album"
                    }
                    disabled={albumPickerDisabled}
                >
                    {albums.map((album) => (
                        <Stack.Toolbar.MenuAction
                            key={album._id}
                            isOn={album._id === selectedAlbum?._id}
                            onPress={() => onSelectAlbum(album._id, album.title)}
                        >
                            {album.title}
                        </Stack.Toolbar.MenuAction>
                    ))}

                    {albumsStatus === "CanLoadMore" && (
                        <Stack.Toolbar.MenuAction icon={toolbarIcon("more")} onPress={onLoadMoreAlbums}>
                            Show more albums
                        </Stack.Toolbar.MenuAction>
                    )}

                    {albumsStatus === "Exhausted" && albums.length === 0 && (
                        <Stack.Toolbar.MenuAction icon={toolbarIcon("add")} onPress={onCreateAlbum}>
                            Create an album
                        </Stack.Toolbar.MenuAction>
                    )}
                </Stack.Toolbar.Menu>

                <Stack.Toolbar.Button
                    icon={toolbarIcon("checkmark")}
                    tintColor={colors.primary}
                    accessibilityLabel={selectedAlbum ? `Save to ${selectedAlbum.title}` : "Save"}
                    hidden={!reviewing}
                    disabled={!selectedAlbum}
                    onPress={onSave}
                />
            </Stack.Toolbar>
        </>
    );
}

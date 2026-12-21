import { toolbarIcon } from "@/src/components/PlatformIcon/toolbar-icon";
import { Stack } from "expo-router";
import type { CameraToolbarsProps } from "./camera-toolbars.types";

/** Native bar items don't truncate custom labels well, so cap the album title. */
const ALBUM_LABEL_MAX_LENGTH = 18;

function truncate(text: string, max: number) {
    return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

/**
 * Camera header: Close (or Discard while reviewing) leading; the "Save to" album
 * picker and the save ✓ trailing. Glass buttons adapt to the viewfinder behind them.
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
    return (
        <>
            <Stack.Toolbar placement="left">
                {reviewing ? (
                    <Stack.Toolbar.Button
                        key="discard"
                        accessibilityLabel={`Discard ${reviewing.type}`}
                        onPress={onDiscard}
                    >
                        Discard
                    </Stack.Toolbar.Button>
                ) : (
                    <Stack.Toolbar.Button
                        key="close"
                        icon={toolbarIcon("close")}
                        accessibilityLabel="Close camera"
                        onPress={onExit}
                    />
                )}
            </Stack.Toolbar>

            <Stack.Toolbar placement="right">
                <Stack.Toolbar.Menu
                    title="Save to"
                    accessibilityLabel={
                        selectedAlbum ? `Saving to ${selectedAlbum.title}. Change album` : "Choose album"
                    }
                    disabled={albumPickerDisabled}
                >
                    <Stack.Toolbar.Label>
                        {albumsStatus === "LoadingFirstPage"
                            ? "Loading…"
                            : selectedAlbum
                                ? truncate(selectedAlbum.title, ALBUM_LABEL_MAX_LENGTH)
                                : "No album"}
                    </Stack.Toolbar.Label>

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

                {/* Right of the album picker so it's clear the destination can still be changed before saving. */}
                <Stack.Toolbar.Button
                    icon={toolbarIcon("checkmark")}
                    variant="done"
                    accessibilityLabel={selectedAlbum ? `Save to ${selectedAlbum.title}` : "Save"}
                    hidden={!reviewing}
                    disabled={!selectedAlbum}
                    onPress={onSave}
                />
            </Stack.Toolbar>
        </>
    );
}

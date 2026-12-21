import type { ColorValue } from "react-native";

export interface AlbumHeaderToolbarProps {
    /** Opens the album's about sheet. */
    onShowInfo: () => void;
    /**
     * Tint for the header's icons.
     * Android only; iOS glass buttons adapt to what's behind them.
     */
    tintColor: ColorValue;
}

export interface AlbumBottomToolbarProps {
    /** Whether the viewer may add photos and videos (hides the + when not). */
    canAdd: boolean;
    /** The album's main action: add photos and videos from the device. */
    onAdd: () => void;
    /** Open the camera for this album. Android shows it as a FAB beside the +; iOS's toolbar has only the +. */
    onCamera: () => void;
}

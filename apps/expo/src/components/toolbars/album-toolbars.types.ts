import type { GalleryLayout, MediaView } from "@/src/lib/albumMediaView";
import type { ColorValue } from "react-native";

export interface AlbumHeaderToolbarProps {
    /** Opens the album's about sheet. */
    onShowInfo: () => void;
    /** The gallery's current filter, and how to change it. */
    view: MediaView;
    onViewChange: (view: MediaView) => void;
    /** Phones only: the grid's column layout. Omit both to hide the layout menu (tablets). */
    layout?: GalleryLayout;
    onLayoutChange?: (layout: GalleryLayout) => void;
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
    /** Open the camera for this album. Android shows it as a FAB beside the +. */
    onCamera: () => void;
    /**
     * iOS only: show a camera button beside the + (iPad). iPhone leaves it out,
     * since its upload sheet opens the camera itself.
     */
    showCamera?: boolean;
}

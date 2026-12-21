import type { ColorValue } from "react-native";

export interface AlbumHeaderToolbarProps {
    /** Opens the album's about sheet. */
    onShowInfo: () => void;
    /**
     * The header's current tint: white over the cover, the text color past it.
     * Android only; iOS glass buttons adapt to what's behind them.
     */
    tintColor: ColorValue;
}

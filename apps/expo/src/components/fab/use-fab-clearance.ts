import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FAB_MARGIN, FAB_SIZE } from "./fab.types";

/** Bottom padding for a scroll view under a `Fab`, so its last row can scroll clear of the button. */
export function useFabClearance() {
    const insets = useSafeAreaInsets();
    return insets.bottom + FAB_MARGIN + FAB_SIZE + FAB_MARGIN;
}

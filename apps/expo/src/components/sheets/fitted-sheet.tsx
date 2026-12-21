import { BottomSheet, BottomSheetView } from "@expo/ui/community/bottom-sheet";
import type { FittedSheetProps } from "./fitted-sheet.types";

/**
 * A native sheet sized to its content. Android's Material sheet already caps
 * its own width on tablets (640dp, centered), so `width` is only used by iOS.
 */
export function FittedSheet({ isPresented, onDismiss, backgroundColor, children }: FittedSheetProps) {
    return (
        <BottomSheet
            index={isPresented ? 0 : -1}
            enablePanDownToClose
            backgroundStyle={{ backgroundColor }}
            onClose={onDismiss}
        >
            <BottomSheetView>{children}</BottomSheetView>
        </BottomSheet>
    );
}

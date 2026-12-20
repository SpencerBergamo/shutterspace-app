import { useAppTheme } from "@/src/context/AppThemeContext";
import { BottomSheet } from "@expo/ui/community/bottom-sheet";
import type { ReactNode } from "react";

/** Half height first; drag up for full height. */
const SNAP_POINTS = ["60%", "100%"];

interface SnapSheetProps {
    open: boolean;
    onClose: () => void;
    children: ReactNode;
}

/**
 * The native sheet for long, scrolling content (comments, emoji): opens at
 * half height, drags to full, opaque like every other sheet. Content sized to
 * fit belongs in the universal `@expo/ui` `BottomSheet` instead.
 */
export function SnapSheet({ open, onClose, children }: SnapSheetProps) {
    const { colors } = useAppTheme();
    return (
        <BottomSheet
            index={open ? 0 : -1}
            snapPoints={SNAP_POINTS}
            enablePanDownToClose
            backgroundStyle={{ backgroundColor: colors.background }}
            onClose={onClose}
        >
            {children}
        </BottomSheet>
    );
}

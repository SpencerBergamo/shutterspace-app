import { useAppTheme } from "@/src/context/AppThemeContext";
import { BottomSheet } from "@expo/ui/community/bottom-sheet";
import type { ReactNode } from "react";
import { Platform } from "react-native";
import { SheetFooterInsetProvider } from "./sheet-footer-inset";
import { SheetResizePump } from "./sheet-resize-pump";

/** Half height first; drag up for full height. */
const SNAP_POINTS = ["60%", "100%"];
const FULL_HEIGHT = ["100%"];

interface SnapSheetProps {
    open: boolean;
    onClose: () => void;
    /**
     * The content ends in a footer pinned to the sheet's bottom (an input). Material's
     * half-height state lays content out at full height and pushes its bottom off
     * screen, which would hide the footer, so on Android these sheets open at full
     * height. Pad the footer with `useSheetFooterInset`.
     */
    pinnedFooter?: boolean;
    children: ReactNode;
}

/**
 * The native sheet for long, scrolling content (comments, emoji): opens at
 * half height, drags to full, opaque like every other sheet. Content sized to
 * fit belongs in the universal `@expo/ui` `BottomSheet` instead.
 */
export function SnapSheet({ open, onClose, pinnedFooter = false, children }: SnapSheetProps) {
    const { colors } = useAppTheme();
    return (
        <>
            {open && pinnedFooter ? <SheetResizePump /> : null}
            <BottomSheet
                index={open ? 0 : -1}
                snapPoints={pinnedFooter && Platform.OS === "android" ? FULL_HEIGHT : SNAP_POINTS}
                enablePanDownToClose
                backgroundStyle={{ backgroundColor: colors.background }}
                onClose={onClose}
            >
                <SheetFooterInsetProvider>{children}</SheetFooterInsetProvider>
            </BottomSheet>
        </>
    );
}

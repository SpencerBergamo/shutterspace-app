import type { ReactElement } from "react";

export interface UploadSheetHostProps {
    isPresented: boolean;
    onDismiss: () => void;
    /**
     * The sheet's content. On iOS it's laid out once at `contentSize` and pinned to
     * the sheet's top: dragging between detents only reveals or clips it, so React
     * Native never re-lays it out mid-drag (that lag is what made things bounce).
     */
    children: ReactElement;
    /** Full-screen size to lay `children` out at (iOS). */
    contentSize: { width: number; height: number };
    /**
     * Pinned to the sheet's bottom edge natively, so it tracks the sheet frame by
     * frame. Centered across the screen width; its height is its own.
     */
    accessory?: ReactElement | null;
    /** The sheet's visible height, once it settles (it changes with the detent). */
    onVisibleHeightChange?: (height: number) => void;
}

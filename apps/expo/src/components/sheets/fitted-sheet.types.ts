import type { ReactNode } from "react";

export interface FittedSheetProps {
    isPresented: boolean;
    onDismiss: () => void;
    /** Opaque sheet color (iOS 26 sheets are otherwise Liquid Glass). */
    backgroundColor: string;
    /**
     * Android only: color of the strip behind the navigation bar, which content can't
     * draw into. Defaults to `backgroundColor`.
     */
    insetColor?: string;
    /** The sheet's width: the window on phones, a card width on tablets (see `useSheetWidth`). */
    width: number;
    children: ReactNode;
}

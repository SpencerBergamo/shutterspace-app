import type { ReactNode } from "react";

export interface FittedSheetProps {
    isPresented: boolean;
    onDismiss: () => void;
    /** Opaque sheet color (iOS 26 sheets are otherwise Liquid Glass). */
    backgroundColor: string;
    /** The sheet's width: the window on phones, a card width on tablets (see `useSheetWidth`). */
    width: number;
    children: ReactNode;
}

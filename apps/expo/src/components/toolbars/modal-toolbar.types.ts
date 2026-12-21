export interface ModalToolbarProps {
    /**
     * Leaves the screen without saving. iOS shows a "Cancel" label or an X;
     * Android always shows an X (Material's close affordance).
     */
    dismiss: {
        kind: "close" | "cancel";
        onPress: () => void;
        accessibilityLabel?: string;
    };
    /**
     * The screen's commit action, if it has one. iOS shows a ✓ done button;
     * Android a text button with `label`.
     */
    confirm?: {
        /** Short verb, e.g. "Save" or "Create". */
        label: string;
        onPress: () => void;
        disabled?: boolean;
        accessibilityLabel?: string;
    };
}

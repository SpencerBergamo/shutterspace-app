import type { PlatformIconName } from "@/src/components/PlatformIcon/platform-icon.types";

export interface FabProps {
    /** SF Symbol on iOS, Material Symbol on Android (`PlatformIconName` maps both). */
    icon: PlatformIconName;
    /** Read by screen readers; the button shows only the icon. */
    accessibilityLabel: string;
    onPress: () => void;
}

/** The button's diameter: Material's standard FAB, and big enough for a glass circle on iOS. */
export const FAB_SIZE = 56;
/** Gap between the button and the screen's edges (above the safe area). */
export const FAB_MARGIN = 16;

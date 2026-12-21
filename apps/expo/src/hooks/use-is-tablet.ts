import { useWindowDimensions } from "react-native";

/** Shortest window side at which we switch to tablet layouts (Material's "medium" breakpoint). */
const TABLET_MIN_SIDE = 600;

/**
 * Window-based (not device-based) so iPad Split View / Stage Manager windows
 * that shrink to phone width fall back to the phone layout.
 */
export function useIsTablet() {
    const { width, height } = useWindowDimensions();
    return {
        isTablet: Math.min(width, height) >= TABLET_MIN_SIDE && width >= TABLET_MIN_SIDE,
        isLandscape: width > height,
        width,
        height,
    };
}

/**
 * iPad presents sign-in / sign-up as a form sheet over the welcome screen.
 * Android's formSheet is a bottom sheet, so Android tablets keep the push.
 */
export function useAuthPresentsAsSheet() {
    return useIsTablet().isTablet && process.env.EXPO_OS === "ios";
}

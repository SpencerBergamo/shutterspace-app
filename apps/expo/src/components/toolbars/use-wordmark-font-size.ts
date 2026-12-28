import { Platform, useWindowDimensions } from "react-native";

/** Material's top app bar title size, used whenever it fits. */
const FULL_SIZE = 20;
/** Smaller than this the wordmark isn't worth reading. */
const MIN_SIZE = 13;
/** Width of "shutterspace" in SansitaOne at `FULL_SIZE`, measured on device and rounded up. */
const FULL_SIZE_WIDTH = 127;
/** Space between the avatar and the wordmark. */
export const WORDMARK_GAP = 8;
/** The bar's start margin (16), the avatar (32) and the gap after it. */
const LEADING_WIDTH = 16 + 32 + WORDMARK_GAP;
/** Four 48dp actions: sort, friends, inbox and search. */
const TRAILING_WIDTH = 4 * 48;

/**
 * Font size that fits the home header's wordmark between the avatar and the
 * actions, or null when there's no room for a readable one (about 320dp wide, or
 * large system text on a small phone). Android's app bar cuts a long title off
 * instead of shrinking it. iOS lays the title out itself: undefined leaves it alone.
 */
export function useWordmarkFontSize(): number | null | undefined {
    const { width, fontScale } = useWindowDimensions();
    if (Platform.OS !== "android") return undefined;

    const room = width - LEADING_WIDTH - TRAILING_WIDTH;
    // The native title takes whole sizes only.
    const size = Math.floor((FULL_SIZE * room) / (FULL_SIZE_WIDTH * fontScale));
    return size < MIN_SIZE ? null : Math.min(FULL_SIZE, size);
}

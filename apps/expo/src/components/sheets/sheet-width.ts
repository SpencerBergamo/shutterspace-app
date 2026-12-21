import { useIsTablet } from "@/src/hooks/use-is-tablet";
import { presentationSizing, type ModifierConfig } from "@expo/ui/swift-ui/modifiers";
import { Platform } from "react-native";
import { SHEET_INSET } from "./sheet-metrics";

/**
 * Width of a content-sized sheet on iPad. iPad presents sheets as a centered
 * card rather than edge to edge; `fitted` sizing makes that card hug content
 * laid out at this width (plus the sheet's insets).
 */
const IPAD_SHEET_WIDTH = 480;

/** Material 3's `ModalBottomSheet` stops growing at 640dp and centres itself on wider windows. */
const ANDROID_SHEET_MAX_WIDTH = 640;

interface SheetWidth {
    /** The whole sheet, edge to edge. */
    sheetWidth: number;
    /** The sheet less `SHEET_INSET` on each side, for sheets whose content sits at the standard inset. */
    contentWidth: number;
    isTablet: boolean;
    /**
     * For the universal `BottomSheet`: sizes the iPad sheet around its content.
     * (The community `BottomSheet` already does this for content-sized sheets.)
     */
    sizingModifiers: ModifierConfig[];
}

/**
 * How wide a content-sized sheet is, and the modifiers that size it. Phones span
 * the window; iPad gets a centered card sized to the content; Android tablets
 * get Material's max-width bottom sheet.
 */
export function useSheetWidth(): SheetWidth {
    const { isTablet, width } = useIsTablet();

    const sheetWidth = !isTablet
        ? width
        : Platform.OS === "ios"
          ? IPAD_SHEET_WIDTH
          : Math.min(width, ANDROID_SHEET_MAX_WIDTH);

    return {
        sheetWidth,
        contentWidth: sheetWidth - SHEET_INSET * 2,
        isTablet,
        sizingModifiers: isTablet && Platform.OS === "ios" ? [presentationSizing("fitted")] : [],
    };
}

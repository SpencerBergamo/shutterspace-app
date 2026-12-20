import { Platform } from "react-native";

/**
 * Shared geometry for every bottom sheet, so cards, tiles and buttons inside a
 * sheet sit concentric with its corners. Change a value here and every sheet
 * follows.
 *
 * Concentric corners: a shape inset `d` points inside a rounded corner of radius
 * `R` looks parallel to it when its own radius is `R - d`.
 */

/**
 * The sheet's own corner radius. iOS 26 floating sheets use ~42pt corners
 * (keep the system shape: don't set `sheetCornerRadius` on routes); Material 3
 * bottom sheets use 28dp top corners.
 */
export const SHEET_CORNER_RADIUS = Platform.OS === "ios" ? 42 : 28;

/** Distance from the sheet's edges to its content (the universal `BottomSheet` pads 16). */
export const SHEET_INSET = 16;

/** Vertical space between stacked cards in a sheet. */
export const SHEET_GAP = 12;

/** Padding inside a sheet card. */
export const SHEET_CARD_PADDING = 16;

/** Smallest radius a nested shape gets, so deep nesting never turns square. */
const MIN_RADIUS = 8;

/** The radius that keeps a shape inset `inset` points inside a corner of `outerRadius` concentric with it. */
export function concentricRadius(outerRadius: number, inset: number): number {
    return Math.max(MIN_RADIUS, outerRadius - inset);
}

/** Cards, tiles and inputs laid out at the sheet's standard inset. */
export const SHEET_CARD_RADIUS = concentricRadius(SHEET_CORNER_RADIUS, SHEET_INSET);

/** Shapes inside a card, e.g. an icon badge or image, at the card's padding. */
export const SHEET_INNER_RADIUS = concentricRadius(SHEET_CARD_RADIUS, SHEET_CARD_PADDING);

/** Shared corner style: continuous curves read as concentric with the system's. */
export const sheetCorner = (radius: number = SHEET_CARD_RADIUS) =>
    ({ borderRadius: radius, borderCurve: "continuous" }) as const;

/** Round icon buttons in a sheet's corner (back, scan), inset `SHEET_INSET` from its edges. */
export const SHEET_ICON_BUTTON_SIZE = 40;

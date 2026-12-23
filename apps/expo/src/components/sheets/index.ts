/**
 * The shared look of every bottom sheet: one geometry (`sheet-metrics`), opaque
 * card surfaces, an opaque sheet background, a title row with a back button,
 * the half/full-height sheet for scrolling content (`SnapSheet`) and the inset
 * that keeps its pinned footer clear of Android's nav bar, and the
 * content width that keeps a sheet phone-sized on tablets (`useSheetWidth`).
 *
 * Optional features pull in native modules (camera, media library, Reanimated), so they
 * are imported from their own files, only by the sheets that use them:
 * - `sheets/qr-scan-reveal`: a QR scanner behind a top-left button.
 * - `sheets/share-code-panel`: a QR code with Share, Copy Link and Download.
 * - `sheets/fitted-sheet`: a content-sized sheet that stays card-width on iPad.
 * - `sheets/sheet-pages`: two pages in one sheet; the detail slides in over the main.
 */
export { opaqueSheetModifiers } from "./sheet-background";
export { SheetCard, sheetCardStyle } from "./sheet-card";
export { SheetBackButton, SheetHeader } from "./sheet-header";
export { SnapSheet } from "./snap-sheet";
export { useSheetFooterInset } from "./sheet-footer-inset";
export { useSheetAutoFocus } from "./use-sheet-auto-focus";
export { useFormSheetBottomInset } from "./form-sheet-inset";
export { useSheetWidth } from "./sheet-width";
export {
    concentricRadius,
    SHEET_CARD_PADDING,
    SHEET_CARD_RADIUS,
    SHEET_CORNER_RADIUS,
    SHEET_GAP,
    SHEET_ICON_BUTTON_SIZE,
    SHEET_INNER_RADIUS,
    SHEET_INSET,
    sheetCorner,
} from "./sheet-metrics";

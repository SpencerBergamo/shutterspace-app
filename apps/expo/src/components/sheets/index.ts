/**
 * The shared look of every bottom sheet: one geometry (`sheet-metrics`), opaque
 * card surfaces, an opaque sheet background, a title row with a back button,
 * and two-page navigation inside a sheet (`SheetPages`).
 *
 * Optional features pull in native modules (camera, media library), so they
 * are imported from their own files, only by the sheets that use them:
 * - `sheets/qr-scan-reveal`: a QR scanner behind a top-left button.
 * - `sheets/share-code-panel`: a QR code with Share, Copy Link and Download.
 */
export { opaqueSheetModifiers } from "./sheet-background";
export { SheetCard, sheetCardStyle } from "./sheet-card";
export { SheetBackButton, SheetHeader } from "./sheet-header";
export { SheetPages } from "./sheet-pages";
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

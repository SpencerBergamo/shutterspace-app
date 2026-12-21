import type { AlbumUploadSheetProps } from "./album-upload-sheet.types";

/**
 * The in-app library sheet is iOS-only (`album-upload-sheet.ios.tsx`). Android
 * adds photos and videos through the system photo picker instead
 * (`useSystemPickerUpload`), which needs no library permission.
 */
export function AlbumUploadSheet(_props: AlbumUploadSheetProps): null {
    return null;
}

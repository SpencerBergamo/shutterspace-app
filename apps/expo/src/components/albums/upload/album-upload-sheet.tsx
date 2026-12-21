import type { AlbumUploadSheetProps } from "./album-upload-sheet.types";

/**
 * The in-app library sheet is iOS-only (`album-upload-sheet.ios.tsx`), and the
 * album screen shows it on iPhone only. Android and iPad add photos and videos
 * through the system photo picker instead
 * (`useSystemPickerUpload`), which needs no library permission.
 */
export function AlbumUploadSheet(_props: AlbumUploadSheetProps): null {
    return null;
}

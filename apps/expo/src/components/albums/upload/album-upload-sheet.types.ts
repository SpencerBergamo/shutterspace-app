import type { Id } from "@shutterspace/backend/convex/_generated/dataModel";

export interface AlbumUploadSheetProps {
    albumId: Id<"albums">;
    albumTitle: string;
    isPresented: boolean;
    onDismiss: () => void;
    /** Close the sheet and use the system photo picker instead (no library access). */
    onUseSystemPicker: () => void;
}

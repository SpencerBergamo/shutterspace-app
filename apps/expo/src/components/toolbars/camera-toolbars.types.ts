import type { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import type { PaginationStatus } from "convex/react";

type CameraAlbum = { _id: Id<"albums">; title: string };

export interface CameraToolbarsProps {
    /** The capture being reviewed (save or discard), or null while shooting. */
    reviewing: { type: "photo" | "video" } | null;
    onExit: () => void;
    onDiscard: () => void;
    onSave: () => void;

    /** Albums that accept uploads, newest first. */
    albums: CameraAlbum[];
    selectedAlbum: CameraAlbum | undefined;
    albumsStatus: PaginationStatus;
    /** Switching mid-recording would make it unclear where the clip lands. */
    albumPickerDisabled: boolean;
    onSelectAlbum: (albumId: Id<"albums">, title: string) => void;
    onLoadMoreAlbums: () => void;
    onCreateAlbum: () => void;
}

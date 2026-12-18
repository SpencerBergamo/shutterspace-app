import { useMediaStore } from "@/src/store/useMediaStore";
import { api } from "@shutterspace/backend/convex/_generated/api";
import type { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import { useQuery } from "convex/react";
import { useMemo } from "react";

export interface UploadedAssetKeys {
    /** False until the server's list has loaded. */
    loaded: boolean;
    /** Device assets this user has already put in the album. */
    uploaded: ReadonlySet<string>;
    /**
     * Device assets in the local upload queue for any album. Jobs are keyed by
     * `assetId` alone, so re-adding one before it finishes would overwrite it.
     */
    inFlight: ReadonlySet<string>;
}

/**
 * Which of this device's photos are already in the album, keyed by `media.assetId`
 * (see `libraryAssetKey`). Per device and per uploader: it never reports other
 * members' uploads.
 */
export function useUploadedAssetKeys(albumId: Id<"albums">): UploadedAssetKeys {
    const remote = useQuery(api.media.myAssetIdsInAlbum, { albumId });
    const pendingUploads = useMediaStore((state) => state.pendingUploads);

    return useMemo(() => {
        const inFlight = new Set<string>();
        const uploaded = new Set(remote ?? []);
        for (const job of Object.values(pendingUploads)) {
            // Committed but not yet pruned from the queue: it's in the album.
            if (job.status === "success" && job.albumId === albumId) uploaded.add(job.assetId);
            else if (job.status !== "success") inFlight.add(job.assetId);
        }
        return { loaded: remote !== undefined, uploaded, inFlight };
    }, [remote, pendingUploads, albumId]);
}

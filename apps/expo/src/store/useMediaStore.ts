import { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { AppState } from "react-native";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { createDebouncedJSONStorage } from "../lib/debouncedStorage";
import type {
    MediaIdentifier,
    ThumbnailState,
    UploadAsset,
    UploadStage,
    UploadTarget,
} from "../lib/uploads/types";

/**
 * - `uploading`: queued or in flight
 * - `waiting`:   paused for a retry backoff or until the device is back online
 * - `error`:     gave up (permanent error or out of attempts); needs a manual retry
 * - `success`:   committed; kept briefly so UIs can confirm, then removed
 */
export type UploadStatus = "uploading" | "waiting" | "error" | "success";

export type PendingUpload = {
    assetId: string;
    albumId: Id<'albums'>;
    uri: string;
    filename: string;
    type: 'image' | 'video';
    width: number;
    height: number;
    duration?: number;
    timestamp: number;
    status: UploadStatus;
    error?: string;
    retryCount: number;

    // Upload-queue state (see src/lib/uploads/upload-queue.ts). Optional so
    // entries persisted by older builds still load.
    asset?: UploadAsset;
    albumTitle?: string;
    stage?: UploadStage;
    target?: UploadTarget;
    identifier?: MediaIdentifier;
    /** Grid-thumbnail step (images); see `ThumbnailState`. */
    thumbnail?: ThumbnailState;
    /** Epoch ms before which the queue won't retry this job. */
    nextAttemptAt?: number;
    completedAt?: number;
    /** Delete the local file once committed (camera captures in the cache dir). */
    deleteFileOnSuccess?: boolean;
    /** Simulator: fake the network round trip (there's no real file). */
    simulated?: boolean;
}

interface MediaStore {
    // normalized media data - keyed by assetId for O(1) access
    pendingUploads: Record<string, PendingUpload>; // assetId -> PendingUpload

    // Actions
    addPendingUpload: (pending: PendingUpload[]) => void;
    updatePendingUpload: (
        assetId: string,
        status: UploadStatus
    ) => void;
    /** Merge fields into an entry; no-op if it no longer exists. */
    patchPendingUpload: (assetId: string, patch: Partial<PendingUpload>) => void;
    removePendingMedia: (assetId: string) => void;
    clearFailedUploads: () => void;

    // Selectors
    getPendingMediaForAlbum: (albumId: Id<'albums'>) => PendingUpload[];
    getFailedUploads: () => PendingUpload[];
}

/**
 * The queue patches an entry at every upload stage, so writes are debounced: a burst
 * of changes is one AsyncStorage write, not a full JSON serialisation per change.
 */
const mediaStoreStorage = createDebouncedJSONStorage<Pick<MediaStore, "pendingUploads">>(() => AsyncStorage);

// Write the latest queue before the app can be killed in the background.
AppState.addEventListener("change", (state) => {
    if (state !== "active") void mediaStoreStorage.flush();
});

export const useMediaStore = create<MediaStore>()(
    persist((set, get) => ({
        pendingUploads: {},
        uploadProgress: {},

        addPendingUpload: (pending) =>
            set((state) => {
                const newUploads = { ...state.pendingUploads };
                pending.forEach(p => {
                    newUploads[p.assetId] = p;
                });
                return { pendingUploads: newUploads };
            }),

        updatePendingUpload: (assetId, status) =>
            set((state) => {
                const upload = state.pendingUploads[assetId];
                if (!upload) return state;

                return {
                    pendingUploads: {
                        ...state.pendingUploads,
                        [assetId]: {
                            ...upload,
                            status,
                            retryCount: status === 'error' ? upload.retryCount + 1 : upload.retryCount,
                        }
                    }
                };
            }),

        patchPendingUpload: (assetId, patch) =>
            set((state) => {
                const upload = state.pendingUploads[assetId];
                if (!upload) return state;
                return {
                    pendingUploads: {
                        ...state.pendingUploads,
                        [assetId]: { ...upload, ...patch },
                    },
                };
            }),

        removePendingMedia: (assetId) =>
            set((state) => {
                const { [assetId]: __, ...remainingUploads } = state.pendingUploads;
                return {
                    pendingUploads: remainingUploads,
                };
            }),

        clearFailedUploads: () =>
            set((state) => {
                const newUploads: Record<string, PendingUpload> = {};

                Object.entries(state.pendingUploads).forEach(([assetId, upload]) => {
                    if (upload.status !== 'error') {
                        newUploads[assetId] = upload;
                    }
                });

                return {
                    pendingUploads: newUploads,
                };
            }),

        getPendingMediaForAlbum: (albumId) =>
            Object.values(get().pendingUploads).filter(p => p.albumId === albumId),

        getFailedUploads: () =>
            Object.values(get().pendingUploads).filter(p => p.status === 'error'),

    }), {
        name: 'media-store',
        storage: mediaStoreStorage,
        // Only the queue is state; everything else is actions.
        partialize: (state) => ({ pendingUploads: state.pendingUploads }),
    }
    )
);
import { create } from "zustand";

/**
 * Whole-percent progress of transfers, by `assetId`. Kept out of `useMediaStore` because it
 * changes many times a second and that store is written to disk. After a restart the queue
 * reads the real position back from the server.
 */
const useProgressStore = create<Record<string, number | undefined>>()(() => ({}));

export function setUploadProgress(assetId: string, sent: number, total: number) {
  if (total <= 0) return;
  const percent = Math.min(100, Math.max(0, Math.floor((sent / total) * 100)));
  // Native events arrive every 100ms; only re-render when the number changes.
  if (useProgressStore.getState()[assetId] !== percent) useProgressStore.setState({ [assetId]: percent });
}

export function clearUploadProgress(assetId: string) {
  if (!(assetId in useProgressStore.getState())) return;
  const { [assetId]: _, ...rest } = useProgressStore.getState();
  useProgressStore.setState(rest, true);
}

export const getUploadProgress = (assetId: string) => useProgressStore.getState()[assetId];

/** 0–100, or undefined when nothing is being sent (queued, preparing). */
export const useUploadProgress = (assetId: string) => useProgressStore((state) => state[assetId]);

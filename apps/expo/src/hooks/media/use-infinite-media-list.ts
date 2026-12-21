import { PendingUpload, useMediaStore } from "@/src/store/useMediaStore";
import { api } from "@shutterspace/backend/convex/_generated/api";
import { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import { Media, type MediaView } from "@shutterspace/backend/types/Media";
import { DEFAULT_MEDIA_VIEW, viewShowsPendingUploads } from "@/src/lib/albumMediaView";
import {
  AlbumMediaRegistryContext,
  type AlbumMediaPages,
  type AlbumMediaRegistry,
} from "@/src/lib/albumMediaRegistry";
import { usePaginatedQuery } from "convex/react";
import { useCallback, useContext, useEffect, useMemo, useSyncExternalStore } from "react";
import { useShallow } from "zustand/react/shallow";

/** Matches the grid's columns × a few screens, so one page fills the viewport with headroom. */
export const MEDIA_PAGE_SIZE = 60;

export type MediaListStatus = "LoadingFirstPage" | "CanLoadMore" | "LoadingMore" | "Exhausted";

/** One cell in an album grid: committed media, or a local upload still on its way. */
export type MediaListItem =
  | { kind: "media"; key: string; media: Media }
  | { kind: "upload"; key: string; upload: PendingUpload };

export interface UseInfiniteMediaListResult {
  /** Grid items: this album's in-flight uploads (newest first), then committed media (newest first). */
  items: MediaListItem[];
  /** Committed media only (what the viewer pages through). */
  media: Media[];
  /** This album's uploads not yet visible as committed media. */
  uploads: PendingUpload[];
  status: MediaListStatus;
  /** Loads the next page; no-op unless more pages exist. */
  loadMore: () => void;
  /** Cold first load. */
  isLoading: boolean;
}

const EMPTY_MEDIA: Media[] = [];
const EMPTY_UPLOADS: PendingUpload[] = [];
const NOOP = () => {};
const NOT_LOADED: AlbumMediaPages = { results: EMPTY_MEDIA, status: "LoadingFirstPage", loadMore: NOOP };

/**
 * The raw realtime subscription to one album's media pages (`media.paginateMedia`).
 * Rendered by the registry's subscription hosts, or directly when there's no registry
 * or for a non-default view. The default view sends no `view` arg, so it shares the
 * registry's subscription.
 */
export function usePaginatedAlbumMedia(
  albumId: Id<"albums"> | undefined,
  view: MediaView = DEFAULT_MEDIA_VIEW,
): AlbumMediaPages {
  return usePaginatedQuery(
    api.media.paginateMedia,
    albumId ? (view === DEFAULT_MEDIA_VIEW ? { albumId } : { albumId, view }) : "skip",
    { initialNumItems: MEDIA_PAGE_SIZE },
  );
}

/**
 * Holds `albumId` in the registry while mounted and reads its published pages. A warm
 * album (opened within the retain window) returns its pages on the first render.
 */
function useRetainedAlbumMedia(
  registry: AlbumMediaRegistry<AlbumMediaPages> | null,
  albumId: Id<"albums"> | undefined,
): AlbumMediaPages | undefined {
  useEffect(() => {
    if (!registry || !albumId) return;
    return registry.acquire(albumId);
  }, [registry, albumId]);

  const subscribe = useCallback(
    (listener: () => void) =>
      registry && albumId ? registry.subscribe(albumId, listener) : NOOP,
    [registry, albumId],
  );
  const getSnapshot = useCallback(
    () => (registry && albumId ? registry.getSnapshot(albumId) : undefined),
    [registry, albumId],
  );
  return useSyncExternalStore(subscribe, getSnapshot);
}

/**
 * Rendering source for an album's media: a realtime paginated Convex subscription
 * (`media.paginateMedia`) merged with the upload queue's entries for the same album, so
 * a capture appears in the grid the moment it's saved and hands off seamlessly to the
 * real item when its `media` row lands (matched by `assetId`).
 *
 * Inside `AlbumMediaRegistryProvider` the subscription is owned by the registry, so it
 * survives this hook unmounting for a short window (see `albumMediaRegistry.ts`).
 * Without a provider it subscribes directly.
 *
 * Mutations (upload / retry / delete) live in `useMediaUpload`.
 */
export function useInfiniteMediaList(
  albumId: Id<"albums"> | undefined,
  view: MediaView = DEFAULT_MEDIA_VIEW,
): UseInfiniteMediaListResult {
  // The registry keeps (and prewarms) the default view only; other views subscribe directly.
  const context = useContext(AlbumMediaRegistryContext);
  const registry = view === DEFAULT_MEDIA_VIEW ? context : null;
  const direct = usePaginatedAlbumMedia(registry ? undefined : albumId, view);
  const retained = useRetainedAlbumMedia(registry, albumId);
  // A retained subscription that threw reports it here, so the error surfaces in the
  // album screen (as it did with a direct subscription), not in the app-wide provider.
  if (registry && retained?.error !== undefined) throw retained.error;
  const { results, status, loadMore: loadMorePage } = registry ? (retained ?? NOT_LOADED) : direct;
  const media = results ?? EMPTY_MEDIA;

  // Only this album's queue entries; `useShallow` keeps the array identity stable while
  // they're unchanged, so other albums' upload progress doesn't re-render this grid.
  const showUploads = viewShowsPendingUploads(view);
  const albumUploads = useMediaStore(
    useShallow((state) =>
      albumId && showUploads
        ? Object.values(state.pendingUploads).filter((upload) => upload.albumId === albumId)
        : EMPTY_UPLOADS,
    ),
  );

  const uploads = useMemo(() => {
    if (albumUploads.length === 0) return EMPTY_UPLOADS;
    // Hand-off: once the committed row is in the list, stop showing the local copy.
    const committed = new Set(media.map((m) => m.assetId));
    const pending = albumUploads.filter((upload) => !committed.has(upload.assetId));
    return pending.length === 0
      ? EMPTY_UPLOADS
      : pending.sort((a, b) => b.timestamp - a.timestamp);
  }, [albumUploads, media]);

  const items = useMemo<MediaListItem[]>(
    () => [
      ...uploads.map((upload) => ({ kind: "upload" as const, key: `upload:${upload.assetId}`, upload })),
      ...media.map((m) => ({ kind: "media" as const, key: m._id, media: m })),
    ],
    [uploads, media],
  );

  const loadMore = useCallback(() => {
    if (status === "CanLoadMore") loadMorePage(MEDIA_PAGE_SIZE);
  }, [status, loadMorePage]);

  return {
    items,
    media,
    uploads,
    status,
    loadMore,
    isLoading: status === "LoadingFirstPage",
  };
}

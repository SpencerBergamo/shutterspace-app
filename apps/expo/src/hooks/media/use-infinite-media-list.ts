import { useMediaStore } from "@/src/store/useMediaStore";
import { api } from "@shutterspace/backend/convex/_generated/api";
import { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import { Media, type MediaView } from "@shutterspace/backend/types/Media";
import { getFirstMediaPageSize, TABLET_NUM_COLUMNS } from "@/src/components/gallery/gallery-layout";
import { isTabletWindow } from "@/src/hooks/use-is-tablet";
import { DEFAULT_MEDIA_VIEW, GALLERY_LAYOUT_MENU, viewShowsPendingUploads } from "@/src/lib/albumMediaView";
import { useAlbumPreferences } from "@/src/store/useAlbumPreferences";
import {
  AlbumMediaRegistryContext,
  type AlbumMediaPages,
  type AlbumMediaRegistry,
} from "@/src/lib/albumMediaRegistry";
import { usePaginatedQuery } from "convex/react";
import { Dimensions } from "react-native";
import { useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useShallow } from "zustand/react/shallow";

/**
 * Each page after the first, on every device. Divisible by 3, 4 and 5, so a page
 * always ends on a full row in every grid layout, and equal to the backend's
 * signing batch limit (`MEDIA_DELIVERY_BATCH_LIMIT`), so a page signs in one call.
 */
export const MEDIA_PAGE_SIZE = 60;

/**
 * The first page: about two screens of this device's grid (see
 * `getFirstMediaPageSize`), so opening an album reads only what's about to be shown.
 *
 * Read from the window and the saved column setting rather than the grid's layout,
 * because the subscription can start before the album screen exists (prewarmed when
 * an album tile is pressed). It's fixed once a subscription starts: changing
 * `initialNumItems` would restart the query, so rotating or switching columns
 * doesn't change it.
 */
export function currentFirstMediaPageSize(): number {
  const { width, height } = Dimensions.get("window");
  const columns = isTabletWindow(width, height)
    ? TABLET_NUM_COLUMNS
    : GALLERY_LAYOUT_MENU[useAlbumPreferences.getState().layout].columns;
  return getFirstMediaPageSize(width, height, columns);
}

export type MediaListStatus = "LoadingFirstPage" | "CanLoadMore" | "LoadingMore" | "Exhausted";

/**
 * One cell in an album grid: committed media, or a local upload still on its way.
 * An upload cell carries only its id; the tile reads its own queue entry, so an
 * upload's progress re-renders that tile, not the whole list.
 */
export type MediaListItem =
  | { kind: "media"; key: string; media: Media }
  | { kind: "upload"; key: string; assetId: string };

export interface UseInfiniteMediaListResult {
  /** Grid items: this album's in-flight uploads (newest first), then committed media (newest first). */
  items: MediaListItem[];
  /** Committed media only (what the viewer pages through). */
  media: Media[];
  status: MediaListStatus;
  /**
   * Loads the next page. A no-op unless more pages exist and the list has changed
   * length since the last request, so repeated calls can't chain-load pages.
   */
  loadMore: () => void;
  /** Cold first load. */
  isLoading: boolean;
}

const EMPTY_MEDIA: Media[] = [];
const EMPTY_IDS: string[] = [];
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
  // Chosen once per subscription; see `currentFirstMediaPageSize`.
  const [initialNumItems] = useState(currentFirstMediaPageSize);
  return usePaginatedQuery(
    api.media.paginateMedia,
    albumId ? (view === DEFAULT_MEDIA_VIEW ? { albumId } : { albumId, view }) : "skip",
    { initialNumItems },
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

  // Only this album's upload ids, newest first. `useShallow` keeps the array identity
  // stable while the set of ids is unchanged, so a stage change on an upload (or any
  // other album's upload) doesn't re-render this list.
  const showUploads = viewShowsPendingUploads(view);
  const albumUploadIds = useMediaStore(
    useShallow((state) => {
      if (!albumId || !showUploads) return EMPTY_IDS;
      const own = Object.values(state.pendingUploads).filter((upload) => upload.albumId === albumId);
      if (own.length === 0) return EMPTY_IDS;
      return own.sort((a, b) => b.timestamp - a.timestamp).map((upload) => upload.assetId);
    }),
  );

  // Hand-off: once the committed row is in the list, stop showing the local copy. The
  // set only rebuilds when the media list changes, not on upload activity.
  const hasUploads = albumUploadIds.length > 0;
  const committedAssetIds = useMemo(
    () => (hasUploads ? new Set(media.map((m) => m.assetId)) : null),
    [media, hasUploads],
  );
  const uploadIds = useMemo(() => {
    if (!committedAssetIds) return EMPTY_IDS;
    const pending = albumUploadIds.filter((id) => !committedAssetIds.has(id));
    return pending.length === 0 ? EMPTY_IDS : pending;
  }, [albumUploadIds, committedAssetIds]);

  // FlashList re-arms `onEndReached` and re-processes the list whenever `data` changes
  // identity, so keep handing back the same array until something in it changes.
  const nextItems = useMemo<MediaListItem[]>(
    () => [
      ...uploadIds.map((assetId) => ({ kind: "upload" as const, key: `upload:${assetId}`, assetId })),
      ...media.map((m) => ({ kind: "media" as const, key: m._id, media: m })),
    ],
    [uploadIds, media],
  );
  const [stableItems, setStableItems] = useState(nextItems);
  const itemsChanged = stableItems !== nextItems && !sameItems(stableItems, nextItems);
  if (itemsChanged) setStableItems(nextItems);
  const items = itemsChanged ? nextItems : stableItems;

  // Only one request per list length: a page that hasn't landed yet (or FlashList
  // re-firing `onEndReached` after a re-render) can't queue another.
  const requestedAtLengthRef = useRef<number | null>(null);
  const loadMore = useCallback(() => {
    if (status !== "CanLoadMore") return;
    if (requestedAtLengthRef.current === media.length) return;
    requestedAtLengthRef.current = media.length;
    loadMorePage(MEDIA_PAGE_SIZE);
  }, [status, media.length, loadMorePage]);

  return {
    items,
    media,
    status,
    loadMore,
    isLoading: status === "LoadingFirstPage",
  };
}

/** Same cells in the same order, each pointing at the same media object. */
function sameItems(a: MediaListItem[], b: MediaListItem[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const y = b[i];
    if (x.key !== y.key) return false;
    if (x.kind === "media" && y.kind === "media" && x.media !== y.media) return false;
  }
  return true;
}

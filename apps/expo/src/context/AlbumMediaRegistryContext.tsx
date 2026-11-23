import { usePaginatedAlbumMedia } from "@/src/hooks/media/use-infinite-media-list";
import {
    AlbumMediaRegistry,
    AlbumMediaRegistryContext,
    type AlbumMediaPages,
} from "@/src/lib/albumMediaRegistry";
import { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import {
    useCallback,
    useLayoutEffect,
    useState,
    useSyncExternalStore,
    type ReactNode,
} from "react";

/**
 * Owns album media subscriptions above the album route, so leaving an album keeps its
 * pages live for a short window and reopening it renders instantly. Bounded LRU; see
 * `AlbumMediaRegistry` for the retain / eviction rules.
 */
export function AlbumMediaRegistryProvider({ children }: { children: ReactNode }) {
    const [registry] = useState(() => new AlbumMediaRegistry<AlbumMediaPages>());
    const subscribeKeys = useCallback(
        (listener: () => void) => registry.subscribeKeys(listener),
        [registry],
    );
    const getKeys = useCallback(() => registry.getKeys(), [registry]);
    const albumIds = useSyncExternalStore(subscribeKeys, getKeys);

    return (
        <AlbumMediaRegistryContext.Provider value={registry}>
            {children}
            {albumIds.map((albumId) => (
                <AlbumMediaSubscription
                    key={albumId}
                    albumId={albumId as Id<"albums">}
                    registry={registry}
                />
            ))}
        </AlbumMediaRegistryContext.Provider>
    );
}

/** Renders nothing; holds one album's paginated subscription and publishes its result. */
function AlbumMediaSubscription({
    albumId,
    registry,
}: {
    albumId: Id<"albums">;
    registry: AlbumMediaRegistry<AlbumMediaPages>;
}) {
    const { results, status, loadMore } = usePaginatedAlbumMedia(albumId);

    useLayoutEffect(() => {
        registry.publish(albumId, { results, status, loadMore });
    }, [registry, albumId, results, status, loadMore]);

    return null;
}

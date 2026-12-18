import { addListener, AssetField, type AssetMetadata, MediaType, Query } from "expo-media-library";
import { useCallback, useEffect, useRef, useState } from "react";

const PAGE_SIZE = 150;

/** Paged library metadata, newest first; reloads when the library changes. */
export function useLibraryAssets(enabled: boolean) {
    const [assets, setAssets] = useState<AssetMetadata[]>([]);
    // True until the first page lands; later reloads swap pages in quietly.
    const [loading, setLoading] = useState(true);
    const done = useRef(false);
    const busy = useRef(false);
    const generation = useRef(0);
    /** Loaded so far: the next page's offset. */
    const count = useRef(0);
    useEffect(() => {
        count.current = assets.length;
    }, [assets]);

    const fetchPage = useCallback(async (offset: number) => {
        return new Query()
            .within(AssetField.MEDIA_TYPE, [MediaType.IMAGE, MediaType.VIDEO])
            .orderBy({ key: AssetField.CREATION_TIME, ascending: false })
            .limit(PAGE_SIZE)
            .offset(offset)
            .exeForMetadata();
    }, []);

    const reload = useCallback(() => {
        const run = ++generation.current;
        done.current = false;
        busy.current = true;
        fetchPage(0)
            .then((page) => {
                if (run !== generation.current) return;
                setAssets(page);
                done.current = page.length < PAGE_SIZE;
            })
            .catch((error) => console.warn("Couldn't read the photo library", error))
            .finally(() => {
                if (run !== generation.current) return;
                busy.current = false;
                setLoading(false);
            });
    }, [fetchPage]);

    const loadMore = useCallback(() => {
        if (busy.current || done.current) return;
        const run = generation.current;
        busy.current = true;
        setLoading(true);
        fetchPage(count.current)
            .then((page) => {
                if (run !== generation.current) return;
                setAssets((existing) => [...existing, ...page]);
                done.current = page.length < PAGE_SIZE;
            })
            .catch((error) => console.warn("Couldn't read the photo library", error))
            .finally(() => {
                if (run !== generation.current) return;
                busy.current = false;
                setLoading(false);
            });
    }, [fetchPage]);

    useEffect(() => {
        if (!enabled) return;
        reload();
        const subscription = addListener(() => reload());
        return () => subscription.remove();
    }, [enabled, reload]);

    return { assets, loading, loadMore, reload };
}

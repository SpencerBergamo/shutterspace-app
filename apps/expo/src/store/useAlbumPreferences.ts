import { DEFAULT_MEDIA_VIEW, GALLERY_LAYOUTS, type GalleryLayout, type MediaView } from "@/src/lib/albumMediaView";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

interface AlbumPreferencesState {
    /** Phone gallery layout, shared by every album and remembered across launches. */
    layout: GalleryLayout;
    /**
     * The filter each album was last viewed with, this session only. Kept here (not in
     * the gallery provider) so the album grid and its media viewer page through the
     * same list, since each route has its own provider.
     */
    views: Record<string, MediaView>;
    setLayout: (layout: GalleryLayout) => void;
    setView: (albumId: string, view: MediaView) => void;
}

export const useAlbumPreferences = create<AlbumPreferencesState>()(
    persist(
        (set) => ({
            layout: "grid3",
            views: {},
            setLayout: (layout) => set({ layout }),
            setView: (albumId, view) => set((state) => ({ views: { ...state.views, [albumId]: view } })),
        }),
        {
            name: "album-preferences",
            version: 1,
            storage: createJSONStorage(() => AsyncStorage),
            partialize: ({ layout }) => ({ layout }),
            merge: (persisted, current) => {
                const stored = (persisted ?? {}) as Partial<AlbumPreferencesState>;
                return {
                    ...current,
                    layout: stored.layout && GALLERY_LAYOUTS.includes(stored.layout) ? stored.layout : current.layout,
                };
            },
        },
    ),
);

export function useAlbumMediaView(albumId: string): MediaView {
    return useAlbumPreferences((state) => state.views[albumId] ?? DEFAULT_MEDIA_VIEW);
}

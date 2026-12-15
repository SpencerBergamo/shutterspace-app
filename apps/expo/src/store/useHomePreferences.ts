import { DEFAULT_ALBUM_SORT, isAlbumSortOption, type AlbumSortOption } from "@/src/lib/albumSort";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export type AlbumLayout = "grid" | "list";

interface HomePreferencesState {
    sortBy: AlbumSortOption;
    layout: AlbumLayout;
    setSortBy: (sortBy: AlbumSortOption) => void;
    toggleLayout: () => void;
}

/** How the home screen arranges albums; remembered across launches. */
export const useHomePreferences = create<HomePreferencesState>()(
    persist(
        (set) => ({
            sortBy: DEFAULT_ALBUM_SORT,
            layout: "grid",
            setSortBy: (sortBy) => set({ sortBy }),
            toggleLayout: () => set((state) => ({ layout: state.layout === "grid" ? "list" : "grid" })),
        }),
        {
            name: "home-preferences",
            version: 1,
            storage: createJSONStorage(() => AsyncStorage),
            partialize: ({ sortBy, layout }) => ({ sortBy, layout }),
            // Ignore stored values this build doesn't know (e.g. a sort removed later).
            merge: (persisted, current) => {
                const stored = (persisted ?? {}) as Partial<HomePreferencesState>;
                return {
                    ...current,
                    sortBy: isAlbumSortOption(stored.sortBy) ? stored.sortBy : current.sortBy,
                    layout: stored.layout === "list" || stored.layout === "grid" ? stored.layout : current.layout,
                };
            },
        },
    ),
);

import type { Album } from "@shutterspace/backend/types/Album";

export type AlbumSortOption = "updated" | "name" | "created";

export const ALBUM_SORT_OPTIONS: readonly {
    value: AlbumSortOption;
    /** Short chip label. */
    label: string;
}[] = [
    { value: "updated", label: "Recent" },
    { value: "name", label: "A–Z" },
    { value: "created", label: "Newest" },
];

export const DEFAULT_ALBUM_SORT: AlbumSortOption = "updated";

export function isAlbumSortOption(value: unknown): value is AlbumSortOption {
    return ALBUM_SORT_OPTIONS.some((option) => option.value === value);
}

/** Lowercased, accent-free text so "cafe" finds "Café". */
export function normalizeSearchText(text: string): string {
    return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

type SearchableAlbum = Pick<Album, "title" | "description" | "location">;

/**
 * True when every word of the query appears in the album's title, description
 * or location name, in any order ("beach 2024" finds "2024 Summer Beach Trip").
 */
export function albumMatchesQuery(album: SearchableAlbum, query: string): boolean {
    const terms = normalizeSearchText(query).split(/\s+/).filter(Boolean);
    if (terms.length === 0) return true;

    const haystack = normalizeSearchText(
        [album.title, album.description, album.location?.name, album.location?.address]
            .filter(Boolean)
            .join(" "),
    );
    return terms.every((term) => haystack.includes(term));
}

type SortableAlbum = Pick<Album, "_id" | "_creationTime" | "title" | "updatedAt">;

/** Returns a new array; ties fall back to most recently updated, then id, so order is stable. */
export function sortAlbums<T extends SortableAlbum>(albums: readonly T[], sortBy: AlbumSortOption): T[] {
    const byUpdated = (a: T, b: T) => b.updatedAt - a.updatedAt;
    const byId = (a: T, b: T) => (a._id < b._id ? -1 : a._id > b._id ? 1 : 0);

    return [...albums].sort((a, b) => {
        let result = 0;
        switch (sortBy) {
            case "name":
                result = a.title.localeCompare(b.title, undefined, { sensitivity: "base", numeric: true });
                break;
            case "created":
                result = b._creationTime - a._creationTime;
                break;
            case "updated":
                break;
        }
        return result || byUpdated(a, b) || byId(a, b);
    });
}

/** Search, then sort: what the home screen shows. */
export function arrangeAlbums<T extends SortableAlbum & SearchableAlbum>(
    albums: readonly T[],
    sortBy: AlbumSortOption,
    query: string,
): T[] {
    const filtered = query.trim() ? albums.filter((album) => albumMatchesQuery(album, query)) : albums;
    return sortAlbums(filtered, sortBy);
}

/** Client mirror of the backend's upload check: archived, trashed and expired albums are read-only. */
export function isAlbumReadOnly(album: Pick<Album, "status" | "isDeleted" | "expiresAt">, now = Date.now()): boolean {
    if (album.status === "archived" || album.status === "trashed" || album.isDeleted) return true;
    return album.expiresAt !== undefined && now >= album.expiresAt;
}

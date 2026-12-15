import type { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import type { Album } from "@shutterspace/backend/types/Album";
import {
    albumMatchesQuery,
    arrangeAlbums,
    isAlbumReadOnly,
    isAlbumSortOption,
    sortAlbums,
} from "./albumSort";

function album(id: string, title: string, overrides: Partial<Album> = {}): Album {
    return {
        _id: id as Id<"albums">,
        _creationTime: 1_000,
        hostId: "host" as Id<"profiles">,
        title,
        isDynamicThumbnail: true,
        openInvites: true,
        status: "active",
        updatedAt: 1_000,
        ...overrides,
    };
}

describe("sortAlbums", () => {
    const albums = [
        album("a", "beach", { _creationTime: 3, updatedAt: 10 }),
        album("b", "Album 10", { _creationTime: 1, updatedAt: 30 }),
        album("c", "Album 9", { _creationTime: 2, updatedAt: 20 }),
    ];

    it("puts the most recently updated first", () => {
        expect(sortAlbums(albums, "updated").map((a) => a._id)).toEqual(["b", "c", "a"]);
    });

    it("sorts names case-insensitively with natural number order", () => {
        expect(sortAlbums(albums, "name").map((a) => a.title)).toEqual(["Album 9", "Album 10", "beach"]);
    });

    it("puts the newest album first", () => {
        expect(sortAlbums(albums, "created").map((a) => a._id)).toEqual(["a", "c", "b"]);
    });

    it("breaks ties by recent activity and does not mutate the input", () => {
        const twins = [
            album("x", "Same", { updatedAt: 1 }),
            album("y", "Same", { updatedAt: 2 }),
        ];
        expect(sortAlbums(twins, "name").map((a) => a._id)).toEqual(["y", "x"]);
        expect(twins.map((a) => a._id)).toEqual(["x", "y"]);
    });
});

describe("albumMatchesQuery", () => {
    const trip = album("t", "2024 Summer Beach Trip", {
        description: "Sun and sand",
        location: { lat: 0, lng: 0, name: "Café del Mar" },
    });

    it.each([
        ["beach", true],
        ["BEACH 2024", true],
        ["sand", true],
        ["cafe", true],
        ["  summer   trip ", true],
        ["", true],
        ["winter", false],
        ["beach winter", false],
    ])("%j → %s", (query, expected) => {
        expect(albumMatchesQuery(trip, query)).toBe(expected);
    });
});

describe("arrangeAlbums", () => {
    it("filters then sorts", () => {
        const albums = [
            album("1", "Zoo day", { updatedAt: 5 }),
            album("2", "Wedding", { updatedAt: 9 }),
            album("3", "Zion hike", { updatedAt: 7 }),
        ];
        expect(arrangeAlbums(albums, "name", "z").map((a) => a.title)).toEqual(["Zion hike", "Zoo day"]);
        expect(arrangeAlbums(albums, "updated", "").map((a) => a._id)).toEqual(["2", "3", "1"]);
    });
});

describe("isAlbumSortOption", () => {
    it("accepts known options only", () => {
        expect(isAlbumSortOption("name")).toBe(true);
        expect(isAlbumSortOption("size")).toBe(false);
        expect(isAlbumSortOption(null)).toBe(false);
    });
});

describe("isAlbumReadOnly", () => {
    it("is read-only when archived, trashed, legacy-deleted or expired", () => {
        expect(isAlbumReadOnly({ status: "active" }, 100)).toBe(false);
        expect(isAlbumReadOnly({ status: "archived" }, 100)).toBe(true);
        expect(isAlbumReadOnly({ status: "trashed" }, 100)).toBe(true);
        expect(isAlbumReadOnly({ isDeleted: true }, 100)).toBe(true);
        expect(isAlbumReadOnly({ status: "active", expiresAt: 100 }, 100)).toBe(true);
        expect(isAlbumReadOnly({ status: "active", expiresAt: 101 }, 100)).toBe(false);
    });
});

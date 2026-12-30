import { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import { AlbumCover } from "@shutterspace/backend/types/Album";
import { renderHook, waitFor } from "@testing-library/react-native";

const mockGetAlbumCoverUrl = jest.fn();

jest.mock("convex/react", () => ({
    useAction: () => mockGetAlbumCoverUrl,
}));

jest.mock("@shutterspace/backend/convex/_generated/api", () => ({
    api: { albums: { getAlbumCoverUrl: "albums.getAlbumCoverUrl" } },
}));

jest.mock("@/src/lib/mediaDeliveryCache", () => ({
    albumCoverCacheKey: (albumId: string, identity: string) => `${albumId}:${identity}`,
    getDeliveryUrlSync: () => undefined,
    ensureDeliveryUrl: async (_key: string, _purpose: string, fetcher: () => Promise<unknown>) => fetcher(),
}));

import useAlbumCover from "./use-album-cover";

const ALBUM = "k57abc123def" as Id<"albums">;
const KEY = `covers/${ALBUM}/0b8f3c3e-6a51-4c3f-9a52-7d7f1c2b9e10.jpg`;
const cover: AlbumCover = { type: "image", imageId: "0b8f3c3e-6a51-4c3f-9a52-7d7f1c2b9e10.jpg", width: 1, height: 1 };

beforeEach(() => {
    mockGetAlbumCoverUrl.mockReset();
});

describe("useAlbumCover", () => {
    it("uses the public covers URL with no Convex call when the album has a key", async () => {
        const { result } = await renderHook(() => useAlbumCover(ALBUM, { cover, publicCoverKey: KEY }));
        expect(result.current).toEqual({
            requesting: false,
            coverUrl: `https://covers.shutterspace.app/${KEY}`,
            mediaId: undefined,
            cacheKey: KEY,
        });
        expect(mockGetAlbumCoverUrl).not.toHaveBeenCalled();
    });

    it("falls back to getAlbumCoverUrl without a key, then switches once the key lands", async () => {
        let resolveUrl!: (url: string) => void;
        mockGetAlbumCoverUrl.mockReturnValue(new Promise<string>((resolve) => { resolveUrl = resolve; }));
        const { result, rerender } = await renderHook(
            ({ publicCoverKey }: { publicCoverKey?: string }) => useAlbumCover(ALBUM, { cover, publicCoverKey }),
            { initialProps: {} },
        );

        // In flight (e.g. the copy hasn't landed yet): spinner, no URL.
        expect(result.current).toMatchObject({ requesting: true, coverUrl: undefined });
        resolveUrl("https://signed.example/cover.jpg");
        await waitFor(() => expect(result.current.coverUrl).toBe("https://signed.example/cover.jpg"));
        expect(result.current.requesting).toBe(false);
        expect(mockGetAlbumCoverUrl).toHaveBeenCalledWith({ albumId: ALBUM });

        await rerender({ publicCoverKey: KEY });
        expect(result.current.coverUrl).toBe(`https://covers.shutterspace.app/${KEY}`);
        expect(mockGetAlbumCoverUrl).toHaveBeenCalledTimes(1);
    });

    it("settles to null when the fallback fails", async () => {
        mockGetAlbumCoverUrl.mockRejectedValue(new Error("boom"));
        jest.spyOn(console, "error").mockImplementation(() => undefined);
        const { result } = await renderHook(() => useAlbumCover(ALBUM, { cover }));
        await waitFor(() => expect(result.current.requesting).toBe(false));
        expect(result.current.coverUrl).toBeNull();
    });

    it("has no cover and makes no call without one", async () => {
        const { result } = await renderHook(() => useAlbumCover(ALBUM, {}));
        expect(result.current).toMatchObject({ requesting: false, coverUrl: null, cacheKey: undefined });
        expect(mockGetAlbumCoverUrl).not.toHaveBeenCalled();
    });

    it("forwards inviteCode to getAlbumCoverUrl when provided", async () => {
        mockGetAlbumCoverUrl.mockResolvedValue("https://signed.example/invite-cover.jpg");
        const { result } = await renderHook(() => useAlbumCover(ALBUM, { cover, inviteCode: "INV123" }));
        await waitFor(() => expect(result.current.coverUrl).toBe("https://signed.example/invite-cover.jpg"));
        expect(mockGetAlbumCoverUrl).toHaveBeenCalledWith({ albumId: ALBUM, inviteCode: "INV123" });
    });
});

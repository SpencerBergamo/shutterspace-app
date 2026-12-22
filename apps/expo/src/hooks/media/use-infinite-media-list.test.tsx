import { useAlbumPreferences } from "@/src/store/useAlbumPreferences";
import { useMediaStore, type PendingUpload } from "@/src/store/useMediaStore";
import { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react-native";
import { Dimensions, Pressable, Text, View } from "react-native";

jest.mock("@react-native-async-storage/async-storage", () =>
    require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

const loadMorePage = jest.fn();
const mockUsePaginatedQuery = jest.fn();

jest.mock("convex/react", () => ({
    usePaginatedQuery: (...args: unknown[]) => mockUsePaginatedQuery(...args),
}));

jest.mock("@shutterspace/backend/convex/_generated/api", () => ({
    api: {
        media: {
            paginateMedia: "media.paginateMedia",
        },
    },
}));

import { AlbumMediaRegistryProvider } from "@/src/context/AlbumMediaRegistryContext";
import {
    ALBUM_MEDIA_RETAIN_MS,
    AlbumMediaRegistryContext,
    MAX_RETAINED_ALBUMS,
} from "@/src/lib/albumMediaRegistry";
import { useContext, useState, useSyncExternalStore } from "react";
import type { MediaView } from "@/src/lib/albumMediaView";
import {
    currentFirstMediaPageSize,
    MEDIA_PAGE_SIZE,
    useInfiniteMediaList,
    type MediaListItem,
} from "./use-infinite-media-list";

const ALBUM = "album1" as Id<"albums">;

/** Every `items` array the hook returned, in render order. */
let renderedItems: MediaListItem[][] = [];

function HookProbe({ albumId, view }: { albumId?: Id<"albums">; view?: MediaView }) {
    const { items, media, status, loadMore, isLoading } = useInfiniteMediaList(albumId, view);
    renderedItems.push(items);

    return (
        <View>
            <Text testID="media-count">{media.length}</Text>
            <Text testID="upload-count">{items.filter((item) => item.kind === "upload").length}</Text>
            <Text testID="item-keys">{items.map((item) => item.key).join(",")}</Text>
            <Text testID="status">{status}</Text>
            <Text testID="is-loading">{String(isLoading)}</Text>
            <Pressable testID="load-more" onPress={loadMore} />
        </View>
    );
}

function upload(assetId: string, albumId: Id<"albums"> = ALBUM, timestamp = 1): PendingUpload {
    return {
        assetId,
        albumId,
        uri: `file:///cache/${assetId}.jpg`,
        filename: assetId,
        type: "image",
        width: 1,
        height: 1,
        timestamp,
        status: "uploading",
        retryCount: 0,
    };
}

describe("useInfiniteMediaList", () => {
    beforeEach(() => {
        loadMorePage.mockClear();
        mockUsePaginatedQuery.mockReset();
        useMediaStore.setState({ pendingUploads: {} });
        renderedItems = [];
    });

    it("returns media and pages when CanLoadMore", async () => {
        mockUsePaginatedQuery.mockReturnValue({
            results: [{ _id: "m1", assetId: "x1" }, { _id: "m2", assetId: "x2" }],
            status: "CanLoadMore",
            loadMore: loadMorePage,
        });

        await render(<HookProbe albumId={ALBUM} />);

        expect(screen.getByTestId("media-count")).toHaveTextContent("2");
        expect(screen.getByTestId("is-loading")).toHaveTextContent("false");

        fireEvent.press(screen.getByTestId("load-more"));
        expect(loadMorePage).toHaveBeenCalledWith(MEDIA_PAGE_SIZE);
    });

    it("skips the query when albumId is undefined", async () => {
        mockUsePaginatedQuery.mockReturnValue({
            results: undefined,
            status: "LoadingFirstPage",
            loadMore: loadMorePage,
        });

        await render(<HookProbe />);

        expect(mockUsePaginatedQuery).toHaveBeenCalledWith(
            "media.paginateMedia",
            "skip",
            { initialNumItems: currentFirstMediaPageSize() },
        );
        expect(screen.getByTestId("media-count")).toHaveTextContent("0");
        expect(screen.getByTestId("is-loading")).toHaveTextContent("true");
    });

    it("does not page when exhausted", async () => {
        mockUsePaginatedQuery.mockReturnValue({
            results: [],
            status: "Exhausted",
            loadMore: loadMorePage,
        });

        await render(<HookProbe albumId={ALBUM} />);

        fireEvent.press(screen.getByTestId("load-more"));
        expect(loadMorePage).not.toHaveBeenCalled();
    });

    it("puts this album's uploads (newest first) ahead of committed media", async () => {
        mockUsePaginatedQuery.mockReturnValue({
            results: [{ _id: "m1", assetId: "x1" }],
            status: "Exhausted",
            loadMore: loadMorePage,
        });
        useMediaStore.setState({
            pendingUploads: {
                a1: upload("a1", ALBUM, 1),
                a2: upload("a2", ALBUM, 2),
                other: upload("other", "album2" as Id<"albums">),
            },
        });

        await render(<HookProbe albumId={ALBUM} />);

        expect(screen.getByTestId("upload-count")).toHaveTextContent("2");
        expect(screen.getByTestId("item-keys")).toHaveTextContent("upload:a2,upload:a1,m1");
    });

    it("hands an upload off to its committed media row (matched by assetId)", async () => {
        mockUsePaginatedQuery.mockReturnValue({
            results: [],
            status: "Exhausted",
            loadMore: loadMorePage,
        });
        useMediaStore.setState({ pendingUploads: { a1: upload("a1") } });

        const view = await render(<HookProbe albumId={ALBUM} />);
        expect(screen.getByTestId("item-keys")).toHaveTextContent("upload:a1");

        // The media row lands while the queue entry is still lingering as "success".
        mockUsePaginatedQuery.mockReturnValue({
            results: [{ _id: "m1", assetId: "a1" }],
            status: "Exhausted",
            loadMore: loadMorePage,
        });
        await act(async () => {
            useMediaStore.setState({
                pendingUploads: { a1: { ...upload("a1"), status: "success" } },
            });
        });
        await view.rerender(<HookProbe albumId={ALBUM} />);

        expect(screen.getByTestId("item-keys")).toHaveTextContent(/^m1$/);
        expect(screen.getByTestId("upload-count")).toHaveTextContent("0");
    });
});

describe("useInfiniteMediaList paging and identity", () => {
    const m1 = { _id: "m1", assetId: "x1" };
    const m2 = { _id: "m2", assetId: "x2" };

    beforeEach(() => {
        loadMorePage.mockClear();
        mockUsePaginatedQuery.mockReset();
        useMediaStore.setState({ pendingUploads: {} });
        renderedItems = [];
    });

    it("asks for the next page once per list length, however often loadMore is called", async () => {
        const page = { results: [m1], status: "CanLoadMore", loadMore: loadMorePage };
        mockUsePaginatedQuery.mockReturnValue(page);
        const view = await render(<HookProbe albumId={ALBUM} />);

        await fireEvent.press(screen.getByTestId("load-more"));
        await fireEvent.press(screen.getByTestId("load-more"));
        await view.rerender(<HookProbe albumId={ALBUM} />);
        await fireEvent.press(screen.getByTestId("load-more"));
        expect(loadMorePage).toHaveBeenCalledTimes(1);

        // The page lands: the list grew, so the next request goes through.
        mockUsePaginatedQuery.mockReturnValue({ ...page, results: [m1, m2] });
        await view.rerender(<HookProbe albumId={ALBUM} />);
        await fireEvent.press(screen.getByTestId("load-more"));
        expect(loadMorePage).toHaveBeenCalledTimes(2);
    });

    it("keeps the first page size once subscribed, even if the column setting changes", async () => {
        // A phone window, where the column setting decides the size.
        const original = Dimensions.get("window");
        const phone = { width: 390, height: 844, scale: 3, fontScale: 1 };
        Dimensions.set({ window: phone, screen: phone });
        mockUsePaginatedQuery.mockReturnValue({ results: [m1], status: "CanLoadMore", loadMore: loadMorePage });
        useAlbumPreferences.setState({ layout: "grid3" });
        const view = await render(<HookProbe albumId={ALBUM} />);
        const first = mockUsePaginatedQuery.mock.calls[0][2];

        // Switching columns would change the size; restarting the query must not happen.
        await act(async () => useAlbumPreferences.setState({ layout: "grid4" }));
        expect(currentFirstMediaPageSize()).not.toBe(first.initialNumItems);
        await view.rerender(<HookProbe albumId={ALBUM} />);

        for (const call of mockUsePaginatedQuery.mock.calls) expect(call[2]).toEqual(first);
        expect(first).toEqual({ initialNumItems: 36 });
        useAlbumPreferences.setState({ layout: "grid3" });
        Dimensions.set({ window: original, screen: original });
    });

    it("keeps the same items array when a re-delivery changes nothing", async () => {
        const results = [m1, m2];
        mockUsePaginatedQuery.mockReturnValue({ results, status: "Exhausted", loadMore: loadMorePage });
        const view = await render(<HookProbe albumId={ALBUM} />);

        // Same rows, new array (as after an unrelated re-render or re-subscription).
        mockUsePaginatedQuery.mockReturnValue({ results: [...results], status: "Exhausted", loadMore: loadMorePage });
        await view.rerender(<HookProbe albumId={ALBUM} />);

        expect(renderedItems.length).toBeGreaterThan(1);
        expect(renderedItems.at(-1)).toBe(renderedItems[0]);
    });

    it("keeps the same items array while an upload moves through its stages", async () => {
        mockUsePaginatedQuery.mockReturnValue({ results: [m1], status: "Exhausted", loadMore: loadMorePage });
        useMediaStore.setState({ pendingUploads: { a1: upload("a1") } });
        await render(<HookProbe albumId={ALBUM} />);
        const before = renderedItems.at(-1);

        await act(async () => {
            useMediaStore.getState().patchPendingUpload("a1", { stage: "uploading" as never });
            useMediaStore.getState().updatePendingUpload("a1", "waiting");
        });

        expect(renderedItems.at(-1)).toBe(before);
    });

    it("hands back a new array when a row changes", async () => {
        mockUsePaginatedQuery.mockReturnValue({ results: [m1], status: "Exhausted", loadMore: loadMorePage });
        const view = await render(<HookProbe albumId={ALBUM} />);
        const before = renderedItems.at(-1);

        mockUsePaginatedQuery.mockReturnValue({
            results: [{ ...m1, status: "ready" }],
            status: "Exhausted",
            loadMore: loadMorePage,
        });
        await view.rerender(<HookProbe albumId={ALBUM} />);

        expect(renderedItems.at(-1)).not.toBe(before);
    });
});

describe("useInfiniteMediaList views", () => {
    beforeEach(() => {
        mockUsePaginatedQuery.mockReset();
        mockUsePaginatedQuery.mockReturnValue({ results: [], status: "Exhausted", loadMore: loadMorePage });
        useMediaStore.setState({ pendingUploads: { a1: upload("a1") } });
    });

    it("sends no view arg for Recents, so it shares the default subscription", async () => {
        await render(<HookProbe albumId={ALBUM} view="recents" />);
        expect(mockUsePaginatedQuery).toHaveBeenCalledWith("media.paginateMedia", { albumId: ALBUM }, {
            initialNumItems: currentFirstMediaPageSize(),
        });
    });

    it("asks the backend for other views", async () => {
        await render(<HookProbe albumId={ALBUM} view="captured" />);
        expect(mockUsePaginatedQuery).toHaveBeenCalledWith(
            "media.paginateMedia",
            { albumId: ALBUM, view: "captured" },
            { initialNumItems: currentFirstMediaPageSize() },
        );
    });

    it("shows in-flight uploads in Recents and My Uploads only", async () => {
        await render(<HookProbe albumId={ALBUM} view="mine" />);
        expect(screen.getByTestId("upload-count")).toHaveTextContent("1");
        await cleanup();

        await render(<HookProbe albumId={ALBUM} view="oldest" />);
        expect(screen.getByTestId("upload-count")).toHaveTextContent("0");
    });
});

describe("useInfiniteMediaList inside AlbumMediaRegistryProvider", () => {
    /** One stable result per album, like Convex's memoized pages. */
    const pagesByAlbum = new Map<string, unknown>();
    function pagesFor(albumId: string) {
        if (!pagesByAlbum.has(albumId)) {
            pagesByAlbum.set(albumId, {
                results: [
                    { _id: `${albumId}-m1`, assetId: `${albumId}-x1` },
                    { _id: `${albumId}-m2`, assetId: `${albumId}-x2` },
                ],
                status: "CanLoadMore",
                loadMore: loadMorePage,
            });
        }
        return pagesByAlbum.get(albumId);
    }

    /** `first-count` is the media count on the probe's first render: warm albums already have data. */
    function WarmProbe({ albumId }: { albumId: Id<"albums"> }) {
        const { media } = useInfiniteMediaList(albumId);
        const [firstCount] = useState(media.length);
        return (
            <View>
                <Text testID="first-count">{firstCount}</Text>
                <Text testID="warm-count">{media.length}</Text>
            </View>
        );
    }

    function Keys() {
        const registry = useContext(AlbumMediaRegistryContext)!;
        const keys = useSyncExternalStore(
            (listener) => registry.subscribeKeys(listener),
            () => registry.getKeys(),
        );
        return <Text testID="retained">{`[${keys.join(",")}]`}</Text>;
    }

    function App({ open }: { open?: Id<"albums"> }) {
        return (
            <AlbumMediaRegistryProvider>
                {open ? <WarmProbe key={open} albumId={open} /> : null}
                <Keys />
            </AlbumMediaRegistryProvider>
        );
    }

    const subscribedAlbums = () =>
        new Set(
            mockUsePaginatedQuery.mock.calls
                .map(([, args]) => args)
                .filter((args): args is { albumId: string } => typeof args === "object" && args !== null)
                .map((args) => args.albumId),
        );

    beforeEach(() => {
        jest.useFakeTimers();
        pagesByAlbum.clear();
        mockUsePaginatedQuery.mockReset();
        mockUsePaginatedQuery.mockImplementation((_query: unknown, args: unknown) =>
            args === "skip"
                ? { results: undefined, status: "LoadingFirstPage", loadMore: loadMorePage }
                : pagesFor((args as { albumId: string }).albumId),
        );
        useMediaStore.setState({ pendingUploads: {} });
    });

    afterEach(async () => {
        // Unmount while timers are still fake, so released albums don't leave real 90s timers.
        await cleanup();
        jest.useRealTimers();
    });

    it("bypasses the registry for non-default views", async () => {
        function ViewProbe() {
            const { media } = useInfiniteMediaList(ALBUM, "oldest");
            return <Text testID="view-count">{media.length}</Text>;
        }
        await render(
            <AlbumMediaRegistryProvider>
                <ViewProbe />
            </AlbumMediaRegistryProvider>,
        );
        expect(mockUsePaginatedQuery).toHaveBeenCalledWith(
            "media.paginateMedia",
            { albumId: ALBUM, view: "oldest" },
            { initialNumItems: currentFirstMediaPageSize() },
        );
    });

    it("subscribes through the registry host, not the screen", async () => {
        await render(<App open={ALBUM} />);
        expect(screen.getByTestId("warm-count")).toHaveTextContent("2");
        // The screen's own call is skipped; only the host subscribes with real args.
        expect(subscribedAlbums()).toEqual(new Set([ALBUM]));
        expect(mockUsePaginatedQuery).toHaveBeenCalledWith("media.paginateMedia", "skip", {
            initialNumItems: currentFirstMediaPageSize(),
        });
    });

    it("reopens a recently closed album with its media on the first render", async () => {
        const view = await render(<App open={ALBUM} />);
        expect(screen.getByTestId("first-count")).toHaveTextContent("0"); // cold

        await view.rerender(<App />);
        await act(async () => {
            jest.advanceTimersByTime(ALBUM_MEDIA_RETAIN_MS - 1000);
        });
        expect(screen.getByTestId("retained")).toHaveTextContent(`[${ALBUM}]`);

        mockUsePaginatedQuery.mockClear();
        await view.rerender(<App open={ALBUM} />);
        expect(screen.getByTestId("first-count")).toHaveTextContent("2"); // warm: no loading state
        expect(screen.getByTestId("warm-count")).toHaveTextContent("2");
        // The same host kept the subscription; nothing new was started for the screen.
        expect(subscribedAlbums()).toEqual(new Set([ALBUM]));
    });

    it("releases the subscription after the retain window", async () => {
        const view = await render(<App open={ALBUM} />);
        await view.rerender(<App />);

        await act(async () => {
            jest.advanceTimersByTime(ALBUM_MEDIA_RETAIN_MS);
        });
        expect(screen.getByTestId("retained")).toHaveTextContent("[]");

        mockUsePaginatedQuery.mockClear();
        await view.rerender(<App />);
        expect(subscribedAlbums().size).toBe(0); // host unmounted

        await view.rerender(<App open={ALBUM} />);
        expect(screen.getByTestId("first-count")).toHaveTextContent("0"); // cold again
    });

    it(`keeps at most ${MAX_RETAINED_ALBUMS} albums subscribed`, async () => {
        const albums = ["a1", "a2", "a3", "a4", "a5"] as Id<"albums">[];
        const view = await render(<App open={albums[0]} />);
        for (const album of albums.slice(1)) await view.rerender(<App open={album} />);
        await view.rerender(<App />);

        expect(screen.getByTestId("retained")).toHaveTextContent("[a3,a4,a5]");
        mockUsePaginatedQuery.mockClear();
        await view.rerender(<App />);
        expect(subscribedAlbums()).toEqual(new Set(["a3", "a4", "a5"]));
    });
});

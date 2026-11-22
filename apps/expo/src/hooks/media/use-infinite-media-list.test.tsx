import { useMediaStore, type PendingUpload } from "@/src/store/useMediaStore";
import { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Pressable, Text, View } from "react-native";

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

import { MEDIA_PAGE_SIZE, useInfiniteMediaList } from "./use-infinite-media-list";

const ALBUM = "album1" as Id<"albums">;

function HookProbe({ albumId }: { albumId?: Id<"albums"> }) {
    const { items, media, uploads, status, loadMore, isLoading } = useInfiniteMediaList(albumId);

    return (
        <View>
            <Text testID="media-count">{media.length}</Text>
            <Text testID="upload-count">{uploads.length}</Text>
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
            { initialNumItems: MEDIA_PAGE_SIZE },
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
        view.rerender(<HookProbe albumId={ALBUM} />);

        expect(screen.getByTestId("item-keys")).toHaveTextContent(/^m1$/);
        expect(screen.getByTestId("upload-count")).toHaveTextContent("0");
    });
});

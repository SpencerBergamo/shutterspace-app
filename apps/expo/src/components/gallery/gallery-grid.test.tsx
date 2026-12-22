import { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import type { MediaListItem } from "@/src/hooks/media/use-infinite-media-list";
import { useMediaStore, type PendingUpload } from "@/src/store/useMediaStore";
import { Media } from "@shutterspace/backend/types/Media";
import { fireEvent, render } from "@testing-library/react-native";
import { Dimensions } from "react-native";
import { AppThemeProvider } from "@/src/context/AppThemeContext";
import { GalleryGrid } from "./gallery-grid";
import {
    COLUMN_GAP,
    getGalleryCellFrame,
    NUM_COLUMNS,
    TABLET_NUM_COLUMNS,
} from "./gallery-layout";

jest.mock("@react-native-async-storage/async-storage", () =>
    require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

jest.mock("expo-router", () => {
    const { View } = require("react-native");
    const Link = ({ children, ...props }: { children?: React.ReactNode }) => (
        <View {...props}>{children}</View>
    );
    Link.AppleZoomTarget = ({ children, ...props }: { children?: React.ReactNode }) => (
        <View {...props}>{children}</View>
    );
    return { Link };
});

jest.mock("@shopify/flash-list", () => {
    const { Dimensions, Pressable, View } = require("react-native");

    return {
        useRecyclingState: jest.requireActual("react").useState,
        FlashList: function MockFlashList({
            data,
            renderItem,
            keyExtractor,
            contentContainerStyle,
            numColumns = 1,
            onEndReached,
            onScrollBeginDrag,
            onScrollEndDrag,
            onLayout,
            onContentSizeChange,
            ListEmptyComponent,
            ListHeaderComponent,
        }: {
            data?: unknown[];
            renderItem: (info: { item: unknown; index: number }) => React.ReactNode;
            keyExtractor: (item: unknown, index: number) => string;
            contentContainerStyle?: { paddingHorizontal?: number };
            numColumns?: number;
            onEndReached?: () => void;
            onScrollBeginDrag?: () => void;
            onScrollEndDrag?: () => void;
            onLayout?: (event: { nativeEvent: { layout: { height: number } } }) => void;
            onContentSizeChange?: (width: number, height: number) => void;
            ListEmptyComponent?: () => React.ReactElement | null;
            ListHeaderComponent?: () => React.ReactElement | null;
        }) {
            if (!data || data.length === 0) {
                return ListEmptyComponent ? <ListEmptyComponent /> : null;
            }

            const horizontalPadding = contentContainerStyle?.paddingHorizontal ?? 0;
            const listWidth = Dimensions.get("window").width - horizontalPadding * 2;
            const columnWidth = listWidth / numColumns;

            return (
                <View testID="gallery-list-content" style={contentContainerStyle}>
                    {ListHeaderComponent ? <ListHeaderComponent /> : null}
                    <Pressable testID="gallery-list-end" onPress={() => onEndReached?.()} />
                    <Pressable testID="gallery-list-drag" onPress={() => onScrollBeginDrag?.()} />
                    <Pressable testID="gallery-list-drag-end" onPress={() => onScrollEndDrag?.()} />
                    <Pressable
                        testID="gallery-list-short-content"
                        onPress={() => {
                            onLayout?.({ nativeEvent: { layout: { height: 800 } } });
                            onContentSizeChange?.(390, 400);
                        }}
                    />
                    <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
                        {data.map((item, index) => (
                            <View key={keyExtractor(item, index)} style={{ width: columnWidth }}>
                                {renderItem({ item, index })}
                            </View>
                        ))}
                    </View>
                </View>
            );
        },
    };
});

jest.mock("@/src/hooks/media/use-media-delivery", () => ({
    __esModule: true,
    default: () => ({
        requesting: false,
        thumbnail: "https://example.com/thumb.jpg",
        handleImageError: jest.fn(),
        requestingVideo: false,
        requestVideo: jest.fn(),
    }),
}));

jest.mock("expo-router/react-navigation", () => ({
    ...jest.requireActual("expo-router/react-navigation"),
    useHeaderHeight: () => 96,
}));

jest.mock("@/src/hooks/media/use-media-upload", () => ({
    useMediaUpload: () => ({ retry: jest.fn(), dismiss: jest.fn() }),
}));

jest.mock("@/src/lib/uploads/upload-queue", () => ({
    OFFLINE_REASON: "Waiting for connection",
}));

jest.mock("expo-video-thumbnails", () => ({
    getThumbnailAsync: jest.fn(() => Promise.resolve({ uri: "file:///frame.jpg" })),
}));

jest.mock("expo-image", () => {
    const { View } = require("react-native");
    return { Image: View };
});

function setScreenWidth(screenWidth: number) {
    Dimensions.set({
        window: {
            width: screenWidth,
            height: 844,
            scale: 2,
            fontScale: 1,
        },
        screen: {
            width: screenWidth,
            height: 844,
            scale: 2,
            fontScale: 1,
        },
    });
}

function createMedia(id: string, index: number): Media {
    return {
        _id: id as Id<"media">,
        _creationTime: 1_700_000_000_000 + index,
        albumId: "album1" as Id<"albums">,
        createdBy: "profile1" as Id<"profiles">,
        assetId: `asset-${id}`,
        filename: `${id}.jpg`,
        identifier: {
            type: "image",
            imageId: `img-${id}`,
            width: 1000,
            height: 1000,
        },
        status: "ready",
    };
}

const albumId = "album1" as Id<"albums">;

const asItems = (media: Media[]): MediaListItem[] =>
    media.map((m) => ({ kind: "media", key: m._id, media: m }));

function createUpload(assetId: string, status: PendingUpload["status"]): PendingUpload {
    return {
        assetId,
        albumId,
        uri: `file:///cache/${assetId}.jpg`,
        filename: assetId,
        type: "image",
        width: 1000,
        height: 1000,
        timestamp: 1,
        status,
        retryCount: 0,
    };
}

describe("GalleryGrid", () => {
    beforeEach(() => {
        setScreenWidth(390);
    });

    it("renders a 3-column grid of tiles with stable keys", async () => {
        const media = [0, 1, 2, 3, 4].map((i) => createMedia(`m${i}`, i));

        const { getAllByTestId } = await render(
            <GalleryGrid items={asItems(media)} albumId={albumId} status="LoadingFirstPage" />,
        { wrapper: AppThemeProvider },
        );

        const items = getAllByTestId("gallery-grid-item");
        expect(items).toHaveLength(5);
        expect(NUM_COLUMNS).toBe(3);

        items.forEach((item, index) => {
            expect(item).toHaveStyle(getGalleryCellFrame(390, index));
        });

        const tiles = getAllByTestId("gallery-tile");
        expect(tiles[0]).toHaveStyle({
            width: "100%",
            height: "100%",
        });
    });

    it("loads more only after the user scrolls toward the end", async () => {
        const media = [0, 1, 2].map((i) => createMedia(`m${i}`, i));
        const onEndReached = jest.fn();

        const { getByTestId } = await render(
            <GalleryGrid
                items={asItems(media)}
                albumId={albumId}
                status="CanLoadMore"
                onEndReached={onEndReached}
            />,
        { wrapper: AppThemeProvider },
        );

        // FlashList re-firing on its own (e.g. after a data change) loads nothing.
        await fireEvent.press(getByTestId("gallery-list-end"));
        expect(onEndReached).not.toHaveBeenCalled();

        await fireEvent.press(getByTestId("gallery-list-drag"));
        await fireEvent.press(getByTestId("gallery-list-end"));
        expect(onEndReached).toHaveBeenCalledTimes(1);
    });

    it("re-arms the scroll gate when a page lands", async () => {
        const onEndReached = jest.fn();
        const first = asItems([0, 1, 2].map((i) => createMedia(`m${i}`, i)));
        const { getByTestId, rerender } = await render(
            <GalleryGrid items={first} albumId={albumId} status="CanLoadMore" onEndReached={onEndReached} />,
            { wrapper: AppThemeProvider },
        );
        await fireEvent.press(getByTestId("gallery-list-drag"));
        await fireEvent.press(getByTestId("gallery-list-end"));
        expect(onEndReached).toHaveBeenCalledTimes(1);

        // The drag ended before the page arrived, so FlashList re-firing after it lands
        // loads nothing...
        await fireEvent.press(getByTestId("gallery-list-drag-end"));
        const next = asItems([0, 1, 2, 3, 4, 5].map((i) => createMedia(`m${i}`, i)));
        await rerender(
            <GalleryGrid items={next} albumId={albumId} status="CanLoadMore" onEndReached={onEndReached} />,
        );
        await fireEvent.press(getByTestId("gallery-list-end"));
        expect(onEndReached).toHaveBeenCalledTimes(1);

        // ...until the user scrolls again.
        await fireEvent.press(getByTestId("gallery-list-drag"));
        await fireEvent.press(getByTestId("gallery-list-end"));
        expect(onEndReached).toHaveBeenCalledTimes(2);
    });

    it("loads more without a scroll when the content doesn't fill the screen", async () => {
        const onEndReached = jest.fn();
        const { getByTestId } = await render(
            <GalleryGrid
                items={asItems([createMedia("m0", 0)])}
                albumId={albumId}
                status="CanLoadMore"
                onEndReached={onEndReached}
            />,
            { wrapper: AppThemeProvider },
        );

        await fireEvent.press(getByTestId("gallery-list-short-content"));
        await fireEvent.press(getByTestId("gallery-list-end"));
        expect(onEndReached).toHaveBeenCalledTimes(1);
    });

    it("renders in-flight uploads ahead of committed media", async () => {
        useMediaStore.setState({ pendingUploads: { a1: createUpload("a1", "uploading") } });
        const items: MediaListItem[] = [
            { kind: "upload", key: "upload:a1", assetId: "a1" },
            ...asItems([createMedia("m0", 0)]),
        ];

        const { getAllByTestId, getByTestId } = await render(
            <GalleryGrid items={items} albumId={albumId} status="Exhausted" />,
        { wrapper: AppThemeProvider },
        );

        expect(getAllByTestId("gallery-grid-item")).toHaveLength(2);
        expect(getByTestId("gallery-upload-tile")).toHaveStyle({ width: "100%", height: "100%" });
        expect(getAllByTestId("gallery-tile")).toHaveLength(1);
    });

    it("starts the grid below the transparent header, with no album cover", async () => {
        const { getByTestId, queryByTestId } = await render(
            <GalleryGrid items={asItems([createMedia("m0", 0)])} albumId={albumId} status="Exhausted" />,
        { wrapper: AppThemeProvider },
        );

        expect(queryByTestId("gallery-grid-header")).toBeNull();
        // useHeaderHeight is mocked to 96; the spacer adds the 2pt row gap.
        expect(getByTestId("gallery-grid-header-spacer")).toHaveStyle({ height: 98 });
    });

    it("renders a 5-column tablet grid", async () => {
        setScreenWidth(1024);
        const media = [0, 1, 2, 3, 4, 5].map((i) => createMedia(`m${i}`, i));

        const { getAllByTestId } = await render(
            <GalleryGrid
                items={asItems(media)}
                albumId={albumId}
                status="Exhausted"
                numColumns={TABLET_NUM_COLUMNS}
            />,
        { wrapper: AppThemeProvider },
        );

        expect(TABLET_NUM_COLUMNS).toBe(5);

        const items = getAllByTestId("gallery-grid-item");
        items.forEach((item, index) => {
            expect(item).toHaveStyle(getGalleryCellFrame(1024, index, TABLET_NUM_COLUMNS));
        });
        // Last column of the first row, then the start of the second row.
        expect(items[4]).toHaveStyle({ paddingLeft: (4 * COLUMN_GAP) / 5, paddingRight: 0 });
        expect(items[5]).toHaveStyle({ paddingLeft: 0, paddingRight: (4 * COLUMN_GAP) / 5 });
    });

    it("shows the empty message once the list is exhausted", async () => {
        const message = "You haven't added any photos or videos to this album yet.";
        const { queryByText, rerender } = await render(
            <GalleryGrid items={[]} albumId={albumId} status="LoadingFirstPage" emptyMessage={message} />,
        { wrapper: AppThemeProvider },
        );
        expect(queryByText(message)).toBeNull();

        await rerender(<GalleryGrid items={[]} albumId={albumId} status="Exhausted" emptyMessage={message} />);
        expect(queryByText(message)).toBeTruthy();
    });
});

import { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import type { MediaListItem } from "@/src/hooks/media/use-infinite-media-list";
import type { PendingUpload } from "@/src/store/useMediaStore";
import { Media } from "@shutterspace/backend/types/Media";
import { fireEvent, render } from "@testing-library/react-native";
import { Dimensions } from "react-native";
import { AppThemeProvider } from "@/src/context/AppThemeContext";
import { GalleryGrid } from "./gallery-grid";
import {
    getGalleryGridItemSpacing,
    NUM_COLUMNS,
} from "./gallery-layout";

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
        FlashList: function MockFlashList({
            data,
            renderItem,
            keyExtractor,
            contentContainerStyle,
            numColumns = 1,
            onEndReached,
            ListEmptyComponent,
        }: {
            data?: unknown[];
            renderItem: (info: { item: unknown; index: number }) => React.ReactNode;
            keyExtractor: (item: unknown, index: number) => string;
            contentContainerStyle?: { paddingHorizontal?: number };
            numColumns?: number;
            onEndReached?: () => void;
            ListEmptyComponent?: () => React.ReactElement | null;
        }) {
            if (!data || data.length === 0) {
                return ListEmptyComponent ? <ListEmptyComponent /> : null;
            }

            const horizontalPadding = contentContainerStyle?.paddingHorizontal ?? 0;
            const listWidth = Dimensions.get("window").width - horizontalPadding * 2;
            const columnWidth = listWidth / numColumns;

            return (
                <View testID="gallery-list-content" style={contentContainerStyle}>
                    <Pressable testID="gallery-list-end" onPress={() => onEndReached?.()} />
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

jest.mock("@/src/hooks/media/use-album-cover", () => ({
    __esModule: true,
    default: () => ({
        requesting: false,
        coverUrl: "https://example.com/cover.jpg",
        mediaId: null,
        cacheKey: "cover.jpg",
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
            expect(item).toHaveStyle({
                flex: 1,
                ...getGalleryGridItemSpacing(index),
            });
        });

        const tiles = getAllByTestId("gallery-tile");
        expect(tiles[0]).toHaveStyle({
            width: "100%",
            aspectRatio: 1,
        });
    });

    it("invokes onEndReached from the list", async () => {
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

        fireEvent.press(getByTestId("gallery-list-end"));
        expect(onEndReached).toHaveBeenCalled();
    });

    it("renders in-flight uploads ahead of committed media", async () => {
        const items: MediaListItem[] = [
            { kind: "upload", key: "upload:a1", upload: createUpload("a1", "uploading") },
            ...asItems([createMedia("m0", 0)]),
        ];

        const { getAllByTestId, getByTestId } = await render(
            <GalleryGrid items={items} albumId={albumId} status="Exhausted" />,
        { wrapper: AppThemeProvider },
        );

        expect(getAllByTestId("gallery-grid-item")).toHaveLength(2);
        expect(getByTestId("gallery-upload-tile")).toHaveStyle({ width: "100%", aspectRatio: 1 });
        expect(getAllByTestId("gallery-tile")).toHaveLength(1);
    });
});

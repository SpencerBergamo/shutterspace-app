import { AppThemeProvider } from "@/src/context/AppThemeContext";
import { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import { Album } from "@shutterspace/backend/types/Album";
import { render } from "@testing-library/react-native";
import { Dimensions } from "react-native";
import { AlbumsList, getAlbumGridItemSpacing, getAlbumGridMetrics } from "./albums-list";

jest.mock("react-native-reanimated", () => {
    const { View } = require("react-native");
    return { __esModule: true, default: { View }, ReduceMotion: { System: "system" } };
});

jest.mock("expo-router", () => {
    const { View } = require("react-native");
    const Link = ({ children, ...props }: { children?: React.ReactNode }) => (
        <View {...props}>{children}</View>
    );
    Link.AppleZoom = ({ children }: { children?: React.ReactNode }) => <>{children}</>;
    return { Link };
});

jest.mock("@shopify/flash-list", () => {
    const { Dimensions, View } = require("react-native");

    return {
        FlashList: function MockFlashList({
            data,
            renderItem,
            keyExtractor,
            contentContainerStyle,
            numColumns = 1,
        }: {
            data?: unknown[];
            renderItem: (info: { item: unknown; index: number }) => React.ReactNode;
            keyExtractor: (item: unknown, index: number) => string;
            contentContainerStyle?: {
                paddingHorizontal?: number;
            };
            numColumns?: number;
        }) {
            if (!data) {
                return null;
            }

            const horizontalPadding = contentContainerStyle?.paddingHorizontal ?? 0;
            const listWidth = Dimensions.get("window").width - horizontalPadding * 2;
            const columnWidth = listWidth / numColumns;

            return (
                <View testID="albums-list-content" style={contentContainerStyle}>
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

jest.mock("@/src/hooks/media/use-album-cover", () => ({
    __esModule: true,
    default: () => ({
        requesting: false,
        coverUrl: null,
        mediaId: null,
        cacheKey: undefined,
    }),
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

function createAlbum(id: string, title: string): Album {
    return {
        _id: id as Id<"albums">,
        _creationTime: 1_700_000_000_000,
        hostId: "host1" as Id<"profiles">,
        title,
        isDynamicThumbnail: false,
        openInvites: false,
        status: "active",
        updatedAt: 1_700_000_000_000,
    };
}

function renderAlbumsList(
    albums: Album[],
    screenWidth: number,
    layoutKey?: string,
) {
    setScreenWidth(screenWidth);

    return render(
        <AppThemeProvider>
            <AlbumsList albums={albums} layoutKey={layoutKey} />
        </AppThemeProvider>,
    );
}

function getStyleProp<T extends object>(element: { props: { style?: T | T[] } }): T {
    const { style } = element.props;
    return Array.isArray(style) ? Object.assign({}, ...style) : (style ?? {}) as T;
}

describe("AlbumsList layout", () => {
    const albums = [
        createAlbum("album-1", "Summer Trip"),
        createAlbum("album-2", "Family Reunion"),
        createAlbum("album-3", "Weekend Hike"),
        createAlbum("album-4", "Birthday Party"),
    ];

    it.each([
        { screenWidth: 390, label: "iPhone 14 width", columns: 2 },
        { screenWidth: 428, label: "iPhone 14 Pro Max width", columns: 2 },
        { screenWidth: 768, label: "tablet portrait width", columns: 3 },
        { screenWidth: 1180, label: "tablet landscape width", columns: 5 },
    ])("uses 1:1 tiles with even spacing at $label ($screenWidth px)", async ({ screenWidth, columns }) => {
        const { horizontalPadding, columnGap, columns: computed } = getAlbumGridMetrics(screenWidth, "grid");
        expect(computed).toBe(columns);

        const { getAllByTestId, getByTestId } = await renderAlbumsList(albums, screenWidth);

        expect(getByTestId("albums-list-content")).toHaveStyle({ paddingHorizontal: horizontalPadding });

        const covers = getAllByTestId("album-tile-cover");
        expect(covers).toHaveLength(albums.length);
        for (const cover of covers) {
            expect(cover).toHaveStyle({ width: "100%", aspectRatio: 1 });
        }

        for (const [index, gridItem] of getAllByTestId("album-grid-item").entries()) {
            expect(gridItem).toHaveStyle({ flex: 1, ...getAlbumGridItemSpacing(index, columns, columnGap) });
        }

        const tileWidth = (screenWidth - horizontalPadding * 2 - columnGap * (columns - 1)) / columns;
        expect(horizontalPadding * 2 + tileWidth * columns + columnGap * (columns - 1)).toBeCloseTo(screenWidth);
    });

    it("keeps equal cover styles across all rendered albums", async () => {
        const { getAllByTestId } = await renderAlbumsList(albums, 390);

        const widths = getAllByTestId("album-tile-cover")
            .map((cover) => getStyleProp<{ width: string | number }>(cover).width);

        expect(new Set(widths).size).toBe(1);
        expect(widths[0]).toBe("100%");
    });

    it("preserves even spacing after the album order changes (sort)", async () => {
        const sortedByName = [...albums].sort((a, b) => a.title.localeCompare(b.title));
        const { columnGap, horizontalPadding } = getAlbumGridMetrics(390, "grid");

        const { getAllByTestId, getByTestId, rerender } = await renderAlbumsList(albums, 390, "updated");

        await rerender(
            <AppThemeProvider>
                <AlbumsList albums={sortedByName} layoutKey="name" />
            </AppThemeProvider>,
        );

        expect(getByTestId("albums-list-content")).toHaveStyle({ paddingHorizontal: horizontalPadding });
        expect(getAllByTestId("album-tile-cover")).toHaveLength(albums.length);
        for (const [index, gridItem] of getAllByTestId("album-grid-item").entries()) {
            expect(gridItem).toHaveStyle(getAlbumGridItemSpacing(index, 2, columnGap));
        }
    });

    it("flows list rows into columns on tablets but keeps one column on phones", async () => {
        setScreenWidth(390);
        const phone = await render(
            <AppThemeProvider>
                <AlbumsList albums={albums} layout="list" />
            </AppThemeProvider>,
        );
        expect(phone.getAllByTestId("album-row")).toHaveLength(4);
        for (const item of phone.getAllByTestId("album-list-item")) {
            expect(item).toHaveStyle({ paddingLeft: 0, paddingRight: 0 });
        }
        await phone.unmount();

        setScreenWidth(1180);
        const tablet = await render(
            <AppThemeProvider>
                <AlbumsList albums={albums} layout="list" />
            </AppThemeProvider>,
        );
        const { columnGap } = getAlbumGridMetrics(1180, "list");
        const [first, second] = tablet.getAllByTestId("album-list-item");
        expect(first).toHaveStyle(getAlbumGridItemSpacing(0, 3, columnGap));
        expect(second).toHaveStyle(getAlbumGridItemSpacing(1, 3, columnGap));
    });
});

/* eslint-disable @typescript-eslint/no-require-imports */
import { AppThemeProvider } from "@/src/context/AppThemeContext";
import { useHomePreferences } from "@/src/store/useHomePreferences";
import type { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import type { Album } from "@shutterspace/backend/types/Album";
import { fireEvent, render, screen, within } from "@testing-library/react-native";

const mockPush = jest.fn();
/** Picks the action sheet option at this index (Recent, A–Z, Newest, Cancel). */
let mockSheetChoice = 0;
const mockShowActionSheet = jest.fn(
    (_options: { options: string[] }, callback: (index?: number) => void) => callback(mockSheetChoice),
);

jest.mock("@expo/react-native-action-sheet", () => ({
    useActionSheet: () => ({ showActionSheetWithOptions: mockShowActionSheet }),
}));
let mockAlbums: Album[] | undefined = [];

jest.mock("expo-router", () => {
    const { View } = require("react-native");
    const Link = ({ children }: { children?: React.ReactNode }) => children;
    Link.AppleZoom = ({ children }: { children?: React.ReactNode }) => children;
    return {
        Link,
        router: { push: (...args: unknown[]) => mockPush(...args) },
        Stack: { Screen: () => null },
        useFocusEffect: () => {},
        View,
    };
});

jest.mock("@/src/hooks/use-all-user-albums", () => ({
    useAllUserAlbums: () => mockAlbums,
}));

jest.mock("convex/react", () => ({
    useQuery: () => ({ nickname: "Riley Jones" }),
}));

jest.mock("@/src/hooks/media/use-album-cover", () => ({
    __esModule: true,
    default: () => ({ requesting: false, coverUrl: null, mediaId: null, cacheKey: undefined }),
}));

jest.mock("@/src/components/PlatformIcon/platform-icon", () => ({
    __esModule: true,
    default: () => null,
}));

jest.mock("@react-native-async-storage/async-storage", () =>
    require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("react-native-reanimated", () => {
    const { View } = require("react-native");
    // Chainable stand-in for layout animation builders (FadeIn.duration(150), ...).
    const builder: Record<string, unknown> = new Proxy({}, { get: () => () => builder });
    return {
        __esModule: true,
        default: { View },
        FadeIn: builder,
        FadeOut: builder,
        LinearTransition: builder,
    };
});
jest.mock("react-native-keyboard-controller", () => ({
    KeyboardStickyView: require("react-native").View,
}));
jest.mock("react-native-safe-area-context", () => ({
    useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));
jest.mock("expo-glass-effect", () => ({
    GlassView: require("react-native").View,
    isLiquidGlassAvailable: () => false,
    isGlassEffectAPIAvailable: () => false,
}));
jest.mock("expo-blur", () => ({ BlurView: require("react-native").View }));
jest.mock("expo-linear-gradient", () => ({ LinearGradient: require("react-native").View }));
jest.mock("expo-haptics", () => ({
    selectionAsync: jest.fn(),
    impactAsync: jest.fn(),
    ImpactFeedbackStyle: { Light: "light", Medium: "medium" },
}));
jest.mock("@/src/lib/albumSnapshotCache", () => ({ rememberAlbum: jest.fn() }));

jest.mock("@shopify/flash-list", () => {
    const { View } = require("react-native");
    return {
        FlashList: function MockFlashList({
            data,
            renderItem,
            keyExtractor,
            ListHeaderComponent,
            ListEmptyComponent,
        }: {
            data?: unknown[];
            renderItem: (info: { item: unknown; index: number }) => React.ReactNode;
            keyExtractor: (item: unknown, index: number) => string;
            ListHeaderComponent?: React.ReactElement;
            ListEmptyComponent?: () => React.ReactElement;
        }) {
            return (
                <View>
                    {ListHeaderComponent}
                    {data && data.length > 0
                        ? data.map((item, index) => (
                              <View key={keyExtractor(item, index)} testID="album-item">
                                  {renderItem({ item, index })}
                              </View>
                          ))
                        : ListEmptyComponent?.()}
                </View>
            );
        },
    };
});

const HomeScreen = require("@/src/app/(home)/index").default;

const HOUR = 60 * 60 * 1000;

function album(id: string, title: string, overrides: Partial<Album> = {}): Album {
    return {
        _id: id as Id<"albums">,
        _creationTime: Date.now() - 100 * HOUR,
        hostId: "host" as Id<"profiles">,
        title,
        isDynamicThumbnail: true,
        openInvites: true,
        status: "active",
        updatedAt: Date.now() - 50 * HOUR,
        ...overrides,
    };
}

function renderHome() {
    return render(
        <AppThemeProvider>
            <HomeScreen />
        </AppThemeProvider>,
    );
}

function visibleTitles() {
    return screen.queryAllByTestId("album-item").map((item) => {
        const label = within(item).getByRole("button").props.accessibilityLabel as string;
        return label.split(/[.,]/)[0];
    });
}

beforeEach(() => {
    mockPush.mockClear();
    mockShowActionSheet.mockClear();
    useHomePreferences.setState({ sortBy: "updated", layout: "grid" });
    mockAlbums = [
        album("a", "Zion Hike", { updatedAt: Date.now() - 2 * HOUR, _creationTime: Date.now() - 10 * HOUR }),
        album("b", "Beach Weekend", { updatedAt: Date.now() - 30 * HOUR, description: "Sun and sand" }),
        album("c", "Wedding", { updatedAt: Date.now() - 1 * HOUR, _creationTime: Date.now() - 500 * HOUR }),
        album("d", "Archive Day", { status: "archived", updatedAt: Date.now() - 900 * HOUR }),
    ];
});

describe("HomeScreen", () => {
    it("lists every album, most recently updated first", async () => {
        await renderHome();
        expect(visibleTitles()).toEqual(["Wedding", "Zion Hike", "Beach Weekend", "Archive Day"]);
        expect(screen.getByText("All albums")).toBeTruthy();
        expect(screen.getByText("4")).toBeTruthy();
    });

    it("greets the user and counts albums active today", async () => {
        await renderHome();
        expect(screen.getByText(/, Riley$/)).toBeTruthy();
        expect(screen.getByText("2 albums active today")).toBeTruthy();
    });

    it("features the most recently updated album with a camera shortcut", async () => {
        await renderHome();
        expect(screen.getByTestId("featured-album").props.accessibilityLabel).toMatch(/^Jump back in: Wedding/);

        await fireEvent.press(screen.getByTestId("featured-album-camera"));
        expect(mockPush).toHaveBeenCalledWith({ pathname: "/(home)/camera", params: { albumId: "c" } });
    });

    it("re-sorts from the sort menu and remembers the choice", async () => {
        await renderHome();
        expect(screen.getByLabelText("Sort: Recently updated")).toBeTruthy();

        mockSheetChoice = 1;
        await fireEvent.press(screen.getByTestId("sort-menu"));
        expect(mockShowActionSheet.mock.calls[0][0].options).toEqual([
            "✓  Recently updated",
            "Name (A–Z)",
            "Newest first",
            "Cancel",
        ]);
        expect(visibleTitles()).toEqual(["Archive Day", "Beach Weekend", "Wedding", "Zion Hike"]);
        expect(useHomePreferences.getState().sortBy).toBe("name");
        expect(screen.getByLabelText("Sort: Name (A–Z)")).toBeTruthy();

        mockSheetChoice = 2;
        await fireEvent.press(screen.getByTestId("sort-menu"));
        expect(visibleTitles()[0]).toBe("Zion Hike");

        // Cancel leaves the order alone.
        mockSheetChoice = 3;
        await fireEvent.press(screen.getByTestId("sort-menu"));
        expect(useHomePreferences.getState().sortBy).toBe("created");
    });

    it("switches between grid and list layouts", async () => {
        await renderHome();
        expect(screen.queryAllByTestId("album-row")).toHaveLength(0);

        await fireEvent.press(screen.getByTestId("toggle-layout"));
        expect(screen.getAllByTestId("album-row")).toHaveLength(4);
        expect(useHomePreferences.getState().layout).toBe("list");
    });

    it("marks archived albums", async () => {
        await renderHome();
        expect(screen.getByLabelText(/^Archive Day, archived/)).toBeTruthy();
    });

    it("searches titles and descriptions from the dock, and clears on close", async () => {
        await renderHome();

        await fireEvent.press(screen.getByTestId("dock-search"));
        // The featured card steps aside while searching.
        expect(screen.queryByTestId("featured-album")).toBeNull();

        await fireEvent.changeText(screen.getByTestId("album-search-input"), "sand");
        expect(visibleTitles()).toEqual(["Beach Weekend"]);
        expect(screen.getByText("Results")).toBeTruthy();

        await fireEvent.changeText(screen.getByTestId("album-search-input"), "nothing here");
        expect(screen.getByText("No Results")).toBeTruthy();

        await fireEvent.press(screen.getByTestId("dock-close-search"));
        expect(screen.queryByTestId("album-search-input")).toBeNull();
        expect(visibleTitles()).toHaveLength(4);
    });

    it("opens the add sheet and the camera from the dock, and settings from the avatar", async () => {
        await renderHome();

        await fireEvent.press(screen.getByTestId("dock-add"));
        expect(mockPush).toHaveBeenLastCalledWith("/(home)/add");

        await fireEvent.press(screen.getByTestId("dock-camera"));
        expect(mockPush).toHaveBeenLastCalledWith("/(home)/camera");

        await fireEvent.press(screen.getByTestId("open-settings"));
        expect(mockPush).toHaveBeenLastCalledWith("/(home)/settings");
    });

    it("skips the featured card when there are only a couple of albums", async () => {
        mockAlbums = mockAlbums!.slice(0, 2);
        await renderHome();
        expect(screen.queryByTestId("featured-album")).toBeNull();
    });

    it("shows a loading skeleton, then a welcome with create and join actions", async () => {
        mockAlbums = undefined;
        const { rerender } = await renderHome();
        expect(screen.getByTestId("albums-skeleton")).toBeTruthy();

        mockAlbums = [];
        await rerender(
            <AppThemeProvider>
                <HomeScreen />
            </AppThemeProvider>,
        );
        expect(screen.getByText("Your albums live here")).toBeTruthy();

        await fireEvent.press(screen.getByText("Create an album"));
        expect(mockPush).toHaveBeenLastCalledWith("/(home)/new-album");

        await fireEvent.press(screen.getByText("Join with a code"));
        expect(mockPush).toHaveBeenLastCalledWith("/(home)/add");
    });
});

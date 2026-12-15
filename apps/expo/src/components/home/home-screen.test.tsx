/* eslint-disable @typescript-eslint/no-require-imports */
import { AppThemeProvider } from "@/src/context/AppThemeContext";
import { useHomePreferences } from "@/src/store/useHomePreferences";
import type { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import type { Album } from "@shutterspace/backend/types/Album";
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";

const mockPush = jest.fn();
let mockAlbums: Album[] | undefined = [];
type MockMenuAction = { id?: string; title: string; state?: string; subactions?: MockMenuAction[] };
/** Latest props each native menu rendered with, by testID. */
const mockMenus = new Map<string, { actions: MockMenuAction[]; onPressAction: (e: { nativeEvent: { event: string } }) => void }>();

jest.mock("@expo/ui/community/menu", () => {
    const { View } = require("react-native");
    return {
        MenuView: (props: { testID: string; children?: React.ReactNode }) => {
            mockMenus.set(props.testID, props as never);
            return <View testID={props.testID}>{props.children}</View>;
        },
    };
});
jest.mock("@/src/components/PlatformIcon/toolbar-icon", () => ({ toolbarIcon: (name: string) => name }));

async function chooseMenuItem(menuTestID: string, actionId: string) {
    const menu = mockMenus.get(menuTestID);
    if (!menu) throw new Error(`No menu ${menuTestID}`);
    await act(async () => menu.onPressAction({ nativeEvent: { event: actionId } }));
}

function checkedItems(menuTestID: string) {
    const flat = (actions: MockMenuAction[]): MockMenuAction[] =>
        actions.flatMap((action) => (action.subactions ? flat(action.subactions) : [action]));
    return flat(mockMenus.get(menuTestID)!.actions)
        .filter((action) => action.state === "on")
        .map((action) => action.id);
}

jest.mock("expo-router", () => {
    const Link = ({ children }: { children?: React.ReactNode }) => children;
    Link.AppleZoom = ({ children }: { children?: React.ReactNode }) => children;
    return {
        Link,
        router: { push: (...args: unknown[]) => mockPush(...args) },
        Stack: { Screen: () => null },
        useFocusEffect: () => {},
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
    mockMenus.clear();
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

    it("re-sorts from the native menu and remembers the choice", async () => {
        await renderHome();
        expect(checkedItems("sort-menu")).toEqual(["updated", "layout:grid"]);

        await chooseMenuItem("sort-menu", "name");
        expect(visibleTitles()).toEqual(["Archive Day", "Beach Weekend", "Wedding", "Zion Hike"]);
        expect(useHomePreferences.getState().sortBy).toBe("name");
        expect(checkedItems("sort-menu")).toEqual(["name", "layout:grid"]);

        await chooseMenuItem("sort-menu", "created");
        expect(visibleTitles()[0]).toBe("Zion Hike");
    });

    it("switches between grid and list from the same menu", async () => {
        await renderHome();
        expect(screen.queryAllByTestId("album-row")).toHaveLength(0);

        await chooseMenuItem("sort-menu", "layout:list");
        expect(screen.getAllByTestId("album-row")).toHaveLength(4);
        expect(useHomePreferences.getState().layout).toBe("list");
        expect(checkedItems("sort-menu")).toEqual(["updated", "layout:list"]);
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

    it("creates or joins from the dock's + menu, opens the camera, and settings from the avatar", async () => {
        await renderHome();

        expect(mockMenus.get("dock-add")!.actions.map((action) => action.title)).toEqual([
            "New Album",
            "Join with Invite",
        ]);
        await chooseMenuItem("dock-add", "create");
        expect(mockPush).toHaveBeenLastCalledWith("/(home)/new-album");
        await chooseMenuItem("dock-add", "join");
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

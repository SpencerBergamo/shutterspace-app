/* eslint-disable @typescript-eslint/no-require-imports */
import { AppThemeProvider } from "@/src/context/AppThemeContext";
import { useHomePreferences } from "@/src/store/useHomePreferences";
import type { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import type { Album } from "@shutterspace/backend/types/Album";
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";

const mockPush = jest.fn();
let mockAlbums: Album[] | undefined = [];
/** Props of the last native header search bar the screen configured. */
let mockSearchBar: {
    onChangeText: (event: { nativeEvent: { text: string } }) => void;
    onFocus: () => void;
    onCancelButtonPress: () => void;
} | null = null;

jest.mock("@/src/components/PlatformIcon/toolbar-icon", () => ({ toolbarIcon: (name: string) => name }));

// Stack.Toolbar items are native; render them as plain views so their wiring can be pressed.
jest.mock("expo-router", () => {
    const { Pressable, Text, View } = require("react-native");
    const Link = ({ children }: { children?: React.ReactNode }) => children;
    Link.AppleZoom = ({ children }: { children?: React.ReactNode }) => children;
    const Group = ({ children }: { children?: React.ReactNode }) => <View>{children}</View>;
    const Toolbar = Object.assign(Group, {
        Button: ({ accessibilityLabel, onPress }: { accessibilityLabel: string; onPress: () => void }) => (
            <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} />
        ),
        Menu: ({ children, accessibilityLabel }: { children?: React.ReactNode; accessibilityLabel?: string }) => (
            <View accessibilityLabel={accessibilityLabel}>{children}</View>
        ),
        MenuAction: ({ children, isOn, onPress }: { children: string; isOn?: boolean; onPress: () => void }) => (
            <Text accessibilityRole="menuitem" accessibilityState={{ checked: !!isOn }} onPress={onPress}>
                {children}
            </Text>
        ),
        View: Group,
        Spacer: () => null,
        SearchBarSlot: () => null,
    });
    return {
        Link,
        router: { push: (...args: unknown[]) => mockPush(...args) },
        Stack: {
            Screen: () => null,
            Title: () => null,
            SearchBar: (props: typeof mockSearchBar) => {
                mockSearchBar = props;
                return null;
            },
            Toolbar,
        },
    };
});

async function chooseMenuItem(title: string) {
    await fireEvent.press(screen.getByRole("menuitem", { name: title }));
}

function checkedItems(menuLabel: RegExp) {
    return within(screen.getByLabelText(menuLabel))
        .getAllByRole("menuitem")
        .filter((item) => item.props.accessibilityState?.checked)
        .map((item) => item.props.children as string);
}

async function search(text: string) {
    await act(async () => mockSearchBar!.onChangeText({ nativeEvent: { text } }));
}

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
jest.mock("react-native-safe-area-context", () => ({
    useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));
jest.mock("expo-glass-effect", () => ({
    GlassView: require("react-native").View,
    isLiquidGlassAvailable: () => false,
    isGlassEffectAPIAvailable: () => false,
}));
jest.mock("expo-blur", () => ({ BlurView: require("react-native").View }));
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
    mockSearchBar = null;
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

    it("features the most recently updated album with a camera shortcut", async () => {
        await renderHome();
        expect(screen.getByTestId("featured-album").props.accessibilityLabel).toMatch(/^Jump back in: Wedding/);

        await fireEvent.press(screen.getByTestId("featured-album-camera"));
        expect(mockPush).toHaveBeenCalledWith({ pathname: "/(home)/camera", params: { albumId: "c" } });
    });

    it("re-sorts from the native menu and remembers the choice", async () => {
        await renderHome();
        expect(checkedItems(/^Sort and view options/)).toEqual(["Recently Updated", "Grid"]);

        await chooseMenuItem("Name");
        expect(visibleTitles()).toEqual(["Archive Day", "Beach Weekend", "Wedding", "Zion Hike"]);
        expect(useHomePreferences.getState().sortBy).toBe("name");
        expect(checkedItems(/^Sort and view options/)).toEqual(["Name", "Grid"]);

        await chooseMenuItem("Date Created");
        expect(visibleTitles()[0]).toBe("Zion Hike");
    });

    it("switches between grid and list from the same menu", async () => {
        await renderHome();
        expect(screen.queryAllByTestId("album-row")).toHaveLength(0);

        await chooseMenuItem("List");
        expect(screen.getAllByTestId("album-row")).toHaveLength(4);
        expect(useHomePreferences.getState().layout).toBe("list");
        expect(checkedItems(/^Sort and view options/)).toEqual(["Recently Updated", "List"]);
    });

    it("marks archived albums", async () => {
        await renderHome();
        expect(screen.getByLabelText(/^Archive Day, archived/)).toBeTruthy();
    });

    it("searches titles and descriptions from the header search bar, and clears on cancel", async () => {
        await renderHome();

        await act(async () => mockSearchBar!.onFocus());
        // The featured card steps aside while searching.
        expect(screen.queryByTestId("featured-album")).toBeNull();

        await search("sand");
        expect(visibleTitles()).toEqual(["Beach Weekend"]);
        expect(screen.getByText("Results")).toBeTruthy();

        await search("nothing here");
        expect(screen.getByText("No Results")).toBeTruthy();

        await act(async () => mockSearchBar!.onCancelButtonPress());
        expect(visibleTitles()).toHaveLength(4);
        expect(screen.getByTestId("featured-album")).toBeTruthy();
    });

    it("creates or joins from the toolbar's + menu, opens the camera, and settings from the avatar", async () => {
        await renderHome();

        const addMenu = within(screen.getByLabelText("Create or join an album"));
        expect(addMenu.getAllByRole("menuitem").map((item) => item.props.children)).toEqual([
            "New Album",
            "Join with Invite",
        ]);
        await chooseMenuItem("New Album");
        expect(mockPush).toHaveBeenLastCalledWith("/(home)/new-album");
        await chooseMenuItem("Join with Invite");
        expect(mockPush).toHaveBeenLastCalledWith("/(home)/add");

        await fireEvent.press(screen.getByLabelText("Open camera"));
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

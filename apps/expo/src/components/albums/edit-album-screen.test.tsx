/* eslint-disable @typescript-eslint/no-require-imports */
import { AppThemeProvider } from "@/src/context/AppThemeContext";
import type { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import type { Album } from "@shutterspace/backend/types/Album";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

const mockBack = jest.fn();
const mockUpdateAlbum = jest.fn();
let mockAlbum: Album | null | undefined;
let mockRole: string | undefined;

jest.mock("@shutterspace/backend/convex/_generated/api", () => ({
    api: {
        albums: { queryAlbum: "albums.queryAlbum", updateAlbum: "albums.updateAlbum" },
        albumMembers: { getMembership: "albumMembers.getMembership" },
    },
}));

jest.mock("convex/react", () => ({
    useQuery: (ref: string) => (ref === "albums.queryAlbum" ? mockAlbum : mockRole),
    useMutation: () => mockUpdateAlbum,
}));

// Header toolbar items are native; render buttons as pressables so Save can be checked.
jest.mock("expo-router", () => {
    const { Pressable, View } = require("react-native");
    const Toolbar = Object.assign(({ children }: { children?: React.ReactNode }) => <View>{children}</View>, {
        Button: ({ accessibilityLabel, disabled, onPress }: { accessibilityLabel: string; disabled?: boolean; onPress: () => void }) => (
            <Pressable
                accessibilityRole="button"
                accessibilityLabel={accessibilityLabel}
                accessibilityState={{ disabled: !!disabled }}
                disabled={disabled}
                onPress={onPress}
            />
        ),
    });
    return {
        router: { back: () => mockBack() },
        Stack: { Screen: () => null, Toolbar },
        useLocalSearchParams: () => ({ id: "album1" }),
    };
});

jest.mock("expo-router/react-navigation", () => ({
    ...jest.requireActual("expo-router/react-navigation"),
    useNavigation: () => ({ dispatch: jest.fn() }),
    usePreventRemove: jest.fn(),
}));

// Pulled in via the shared album-route helper; this screen doesn't use the gallery.
jest.mock("@/src/context/AlbumGalleryContext", () => ({
    AlbumGalleryProvider: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock("@/src/components/PlatformIcon/toolbar-icon", () => ({ toolbarIcon: (name: string) => name }));
jest.mock("@react-native-async-storage/async-storage", () =>
    require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

const EditAlbumScreen = require("@/src/app/(home)/album/[id]/settings").default;

function album(overrides: Partial<Album> = {}): Album {
    return {
        _id: "album1" as Id<"albums">,
        _creationTime: Date.now(),
        hostId: "host" as Id<"profiles">,
        title: "Beach Weekend",
        description: "Sun and sand",
        isDynamicThumbnail: true,
        openInvites: true,
        status: "active",
        updatedAt: Date.now(),
        ...overrides,
    };
}

function renderScreen() {
    return render(
        <AppThemeProvider>
            <EditAlbumScreen />
        </AppThemeProvider>,
    );
}

beforeEach(() => {
    mockBack.mockClear();
    mockUpdateAlbum.mockReset().mockResolvedValue(undefined);
    mockAlbum = album();
    mockRole = "host";
});

describe("Edit Album", () => {
    it("fills the form from the album and saves only what changed", async () => {
        await renderScreen();
        expect(screen.getByTestId("album-title-input").props.value).toBe("Beach Weekend");
        expect(screen.getByTestId("album-description-input").props.value).toBe("Sun and sand");
        expect(screen.getByLabelText("Save").props.accessibilityState.disabled).toBe(true);

        await fireEvent.changeText(screen.getByTestId("album-title-input"), "  Beach Trip ");
        expect(screen.getByLabelText("Save").props.accessibilityState.disabled).toBe(false);

        await act(async () => fireEvent.press(screen.getByLabelText("Save")));
        expect(mockUpdateAlbum).toHaveBeenCalledWith({
            albumId: "album1",
            title: "Beach Trip",
            description: undefined,
            openInvites: undefined,
        });
        expect(mockBack).toHaveBeenCalled();
    });

    it("can clear the description and turn off open invites", async () => {
        await renderScreen();

        await fireEvent.changeText(screen.getByTestId("album-description-input"), "");
        await fireEvent(screen.getByTestId("album-open-invites-switch"), "valueChange", false);
        await act(async () => fireEvent.press(screen.getByLabelText("Save")));

        expect(mockUpdateAlbum).toHaveBeenCalledWith({
            albumId: "album1",
            title: undefined,
            description: "",
            openInvites: false,
        });
    });

    it("won't save an empty title", async () => {
        await renderScreen();
        await fireEvent.changeText(screen.getByTestId("album-title-input"), "");
        expect(screen.getByText("Don't forget to title your album!")).toBeTruthy();
        expect(screen.getByLabelText("Save").props.accessibilityState.disabled).toBe(true);
    });

    it("is read-only for members who can't manage the album", async () => {
        mockRole = "member";
        await renderScreen();
        expect(screen.getByTestId("album-read-only-notice")).toHaveTextContent(/host and moderators/);
        expect(screen.queryByLabelText("Save")).toBeNull();
        expect(screen.getByTestId("album-title-input").props.editable).toBe(false);
        expect(screen.getByTestId("album-open-invites-switch").props.disabled).toBe(true);
    });

    it("is read-only once the album is archived", async () => {
        mockAlbum = album({ status: "archived" });
        await renderScreen();
        expect(screen.getByTestId("album-read-only-notice")).toHaveTextContent(/archived/);
        expect(screen.queryByLabelText("Save")).toBeNull();
    });
});

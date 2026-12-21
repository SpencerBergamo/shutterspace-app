/* eslint-disable @typescript-eslint/no-require-imports */
import { AppThemeProvider } from "@/src/context/AppThemeContext";
import type { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import type { Media } from "@shutterspace/backend/types/Media";
import { fireEvent, render, screen, within } from "@testing-library/react-native";
import { MediaViewerOverlay, type MediaDetails } from "./media-viewer-overlay";

const mockPush = jest.fn();
const mockSetReaction = jest.fn((_args: unknown) => Promise.resolve(null));
const mockSetCaption = jest.fn((_args: unknown) => Promise.resolve(null));
const mockDownload = jest.fn();
const mockReport = jest.fn();

jest.mock("expo-router", () => ({ router: { push: (...args: unknown[]) => mockPush(...args) } }));

jest.mock("convex/react", () => ({
    useMutation: (ref: unknown) => {
        const name = require("convex/server").getFunctionName(ref);
        const fn =
            name === "reactions:setReaction"
                ? mockSetReaction
                : name === "mediaDetails:setCaption"
                  ? mockSetCaption
                  : jest.fn(() => Promise.resolve());
        return Object.assign((args: unknown) => fn(args), { withOptimisticUpdate: () => (args: unknown) => fn(args) });
    },
}));

jest.mock("./use-media-actions", () => ({
    errorMessage: () => "Please try again.",
    useMediaActions: () => ({ download: mockDownload, downloading: false, report: mockReport }),
}));

type MockMenuAction = {
    id: string;
    title: string;
    subactions?: MockMenuAction[];
    attributes?: { hidden?: boolean; disabled?: boolean };
};

// The native menu: render each visible leaf action as a pressable menu item.
jest.mock("@expo/ui/community/menu", () => {
    const { Text, View } = require("react-native");
    const leaves = (actions: MockMenuAction[]): MockMenuAction[] =>
        actions.flatMap((a) => (a.subactions ? leaves(a.subactions) : [a])).filter((a) => !a.attributes?.hidden);
    return {
        MenuView: ({ actions, onPressAction, children }: {
            actions: MockMenuAction[];
            onPressAction: (e: { nativeEvent: { event: string } }) => void;
            children: React.ReactNode;
        }) => (
            <View>
                {children}
                {leaves(actions).map((a) => (
                    <Text
                        key={a.id}
                        accessibilityRole="menuitem"
                        accessibilityState={{ disabled: !!a.attributes?.disabled }}
                        onPress={() => onPressAction({ nativeEvent: { event: a.id } })}
                    >
                        {a.title}
                    </Text>
                ))}
            </View>
        ),
    };
});

jest.mock("@expo/ui/community/bottom-sheet", () => {
    const { View } = require("react-native");
    return {
        BottomSheet: ({ index, children }: { index: number; children: React.ReactNode }) =>
            index >= 0 ? <View testID="bottom-sheet">{children}</View> : null,
    };
});

jest.mock("react-native-reanimated", () => {
    const { View } = require("react-native");
    // Chainable stand-in for layout animation builders (FadeIn.duration(150), ...).
    const builder: Record<string, unknown> = new Proxy({}, { get: () => () => builder });
    return { __esModule: true, default: { View }, FadeIn: builder, FadeOut: builder, ZoomIn: builder };
});
jest.mock("expo-glass-effect", () => {
    const { View } = require("react-native");
    return { GlassView: View, isLiquidGlassAvailable: () => false, isGlassEffectAPIAvailable: () => false };
});
jest.mock("expo-haptics", () => ({
    impactAsync: jest.fn(),
    selectionAsync: jest.fn(),
    notificationAsync: jest.fn(),
    ImpactFeedbackStyle: {},
    NotificationFeedbackType: {},
}));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("@/src/components/Avatar", () => () => null);
jest.mock("@/src/components/PlatformIcon/platform-icon", () => () => null);
jest.mock("@/src/components/PlatformIcon/toolbar-icon", () => ({ toolbarIcon: (name: string) => name }));

const albumId = "album1" as Id<"albums">;
const mediaId = "media1" as Id<"media">;

function photo(overrides: Partial<Media> = {}): Media {
    return {
        _id: mediaId,
        _creationTime: 0,
        albumId,
        createdBy: "p_uploader" as Id<"profiles">,
        assetId: "a",
        filename: "photo.jpg",
        identifier: { type: "image", imageId: "img.jpg" },
        ...overrides,
    } as Media;
}

function details(overrides: Partial<MediaDetails> = {}): MediaDetails {
    return {
        mediaId,
        caption: undefined,
        takenAt: Date.UTC(2025, 11, 8),
        uploader: { _id: "p_uploader" as Id<"profiles">, nickname: "Ryan", avatarKey: undefined, ssoAvatarUrl: undefined },
        reactions: { counts: [], total: 0, mine: null },
        commentCount: 2,
        reportedByMe: false,
        permissions: { delete: true, editCaption: true, move: true, report: true, interact: true },
        ...overrides,
    } as MediaDetails;
}

const onDelete = jest.fn();
const onOpenComments = jest.fn();

function renderOverlay(props: { media?: Media; details?: MediaDetails; albumReadOnly?: boolean } = {}) {
    return render(
        <AppThemeProvider>
            <MediaViewerOverlay
                albumId={albumId}
                media={props.media ?? photo()}
                details={props.details ?? details()}
                albumReadOnly={props.albumReadOnly ?? false}
                onClose={jest.fn()}
                onDelete={onDelete}
                onOpenComments={onOpenComments}
            />
        </AppThemeProvider>,
    );
}

const menuItems = () => screen.queryAllByRole("menuitem").map((item) => item.props.children as string);
const choose = async (title: string) => fireEvent.press(screen.getByRole("menuitem", { name: title }));

beforeEach(() => jest.clearAllMocks());

describe("••• menu", () => {
    it("offers every action the viewer may use", async () => {
        await renderOverlay();
        expect(menuItems()).toEqual(["Add Caption", "Save to Photos", "Move to Album", "Flag Inappropriate", "Delete Photo"]);
    });

    it("hides what a plain member can't do", async () => {
        await renderOverlay({ details: details({ permissions: { delete: false, editCaption: false, move: false, report: true, interact: true } }) });
        expect(menuItems()).toEqual(["Save to Photos", "Flag Inappropriate"]);
    });

    it("has no caption editing in an archived album, and no Save for videos", async () => {
        await renderOverlay({
            albumReadOnly: true,
            media: photo({ identifier: { type: "video", videoUid: "v" } as Media["identifier"] }),
        });
        expect(menuItems()).toEqual(["Move to Album", "Flag Inappropriate", "Delete Video"]);
    });

    it("says Edit Caption when there is one, and Flagged once flagged", async () => {
        await renderOverlay({ details: details({ caption: "Hi", reportedByMe: true }) });
        expect(menuItems()).toContain("Edit Caption");
        expect(screen.getByRole("menuitem", { name: "Flagged" }).props.accessibilityState).toEqual({ disabled: true });
    });

    it("edits the caption in a sheet, saving only a change", async () => {
        await renderOverlay({ details: details({ caption: "Hi" }) });
        expect(screen.queryByTestId("caption-input")).toBeNull();
        await choose("Edit Caption");

        const save = screen.getByRole("button", { name: "Save caption" });
        expect(screen.getByTestId("caption-input").props.value).toBe("Hi");
        expect(save.props.accessibilityState).toMatchObject({ disabled: true });

        await fireEvent.changeText(screen.getByTestId("caption-input"), "Sunset");
        await fireEvent.press(save);
        expect(mockSetCaption).toHaveBeenCalledWith({ mediaId, caption: "Sunset" });
        expect(mockPush).not.toHaveBeenCalled();
    });

    it("opens the move sheet", async () => {
        await renderOverlay();
        await choose("Move to Album");
        expect(mockPush).toHaveBeenLastCalledWith({
            pathname: "/album/[id]/move/[mediaId]",
            params: { id: albumId, mediaId },
        });
    });

    it("saves, flags and deletes", async () => {
        const media = photo();
        await renderOverlay({ media });
        await choose("Save to Photos");
        expect(mockDownload).toHaveBeenCalledWith(media);
        await choose("Flag Inappropriate");
        expect(mockReport).toHaveBeenCalledWith(media, "Photo");
        await choose("Delete Photo");
        expect(onDelete).toHaveBeenCalled();
    });
});

describe("comments button", () => {
    it("shows the count and opens comments", async () => {
        await renderOverlay();
        await fireEvent.press(screen.getByLabelText("Comments, 2"));
        expect(onOpenComments).toHaveBeenCalled();
    });
});

describe("heart", () => {
    const heart = () => screen.getByTestId("viewer-react");

    it("likes with a tap", async () => {
        await renderOverlay();
        expect(heart().props.accessibilityLabel).toBe("Like");
        await fireEvent.press(heart());
        expect(mockSetReaction).toHaveBeenCalledWith({ mediaId, emoji: "❤️" });
    });

    it("takes your reaction back with a tap, whatever it was", async () => {
        await renderOverlay({ details: details({ reactions: { counts: [{ emoji: "😂", count: 1 }], total: 1, mine: "😂" } }) });
        expect(heart().props.accessibilityLabel).toBe("Remove your 😂 reaction");
        await fireEvent.press(heart());
        expect(mockSetReaction).toHaveBeenCalledWith({ mediaId, emoji: null });
    });

    it("opens the reaction bar when held, and closes it on a tap outside", async () => {
        await renderOverlay();
        expect(screen.queryByTestId("reaction-bar")).toBeNull();
        await fireEvent(heart(), "longPress");
        expect(screen.getByTestId("reaction-bar")).toBeTruthy();
        await fireEvent.press(screen.getByTestId("reaction-bar-backdrop"));
        expect(screen.queryByTestId("reaction-bar")).toBeNull();
        expect(mockSetReaction).not.toHaveBeenCalled();
    });

    it("reacts with a quick reaction and closes the bar", async () => {
        await renderOverlay();
        await fireEvent(heart(), "longPress");
        await fireEvent.press(screen.getByLabelText("React with 😂"));
        expect(mockSetReaction).toHaveBeenCalledWith({ mediaId, emoji: "😂" });
        expect(screen.queryByTestId("reaction-bar")).toBeNull();
    });

    it("takes back your reaction when you pick it again", async () => {
        await renderOverlay({ details: details({ reactions: { counts: [{ emoji: "🔥", count: 1 }], total: 1, mine: "🔥" } }) });
        await fireEvent(heart(), "longPress");
        await fireEvent.press(within(screen.getByTestId("reaction-bar")).getByLabelText("Remove your 🔥 reaction"));
        expect(mockSetReaction).toHaveBeenCalledWith({ mediaId, emoji: null });
    });

    it("reacts with any emoji from the + sheet", async () => {
        await renderOverlay();
        await fireEvent(heart(), "longPress");
        await fireEvent.press(screen.getByLabelText("More emoji"));
        expect(screen.queryByTestId("reaction-bar")).toBeNull();
        await fireEvent.changeText(screen.getByTestId("emoji-search"), "pizza");
        await fireEvent.press(screen.getByLabelText("pizza"));
        expect(mockSetReaction).toHaveBeenCalledWith({ mediaId, emoji: "🍕" });
        expect(screen.queryByTestId("bottom-sheet")).toBeNull();
    });
});

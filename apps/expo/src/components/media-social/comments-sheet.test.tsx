/* eslint-disable @typescript-eslint/no-require-imports */
import { AppThemeProvider } from "@/src/context/AppThemeContext";
import type { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import { fireEvent, render, screen } from "@testing-library/react-native";
import * as Clipboard from "expo-clipboard";
import { Alert, type AlertButton } from "react-native";
import type { MediaComment } from "./comment-thread";
import { CommentsSheet } from "./comments-sheet";

const mockAddComment = jest.fn((_args: unknown) => Promise.resolve());
const mockDeleteComment = jest.fn((_args: unknown) => Promise.resolve());
let mockComments: MediaComment[] | null | undefined;

jest.mock("convex/react", () => ({
    useQuery: () => mockComments,
    useMutation: (ref: unknown) => {
        const name = require("convex/server").getFunctionName(ref);
        const fn = name === "comment:addComment" ? mockAddComment : mockDeleteComment;
        return Object.assign((args: unknown) => fn(args), { withOptimisticUpdate: () => (args: unknown) => fn(args) });
    },
}));

type MockMenuAction = { id: string; title: string; attributes?: { hidden?: boolean } };

// The native long-press menu: render its visible actions as pressable menu items.
jest.mock("@expo/ui/community/menu", () => {
    const { Text, View } = require("react-native");
    return {
        MenuView: ({ actions, onPressAction, children }: {
            actions: MockMenuAction[];
            onPressAction: (e: { nativeEvent: { event: string } }) => void;
            children: React.ReactNode;
        }) => (
            <View>
                {children}
                {actions
                    .filter((a) => !a.attributes?.hidden)
                    .map((a) => (
                        <Text
                            key={a.id}
                            accessibilityRole="menuitem"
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

jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn() }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("expo-haptics", () => ({ notificationAsync: jest.fn(), NotificationFeedbackType: {} }));
jest.mock("@/src/components/Avatar", () => () => null);
jest.mock("@/src/components/PlatformIcon/platform-icon", () => () => null);
jest.mock("@/src/components/PlatformIcon/toolbar-icon", () => ({ toolbarIcon: (name: string) => name }));

const mediaId = "media1" as Id<"media">;

function comment(id: string, text: string, overrides: Partial<MediaComment> = {}): MediaComment {
    return {
        _id: id as Id<"comments">,
        text,
        createdAt: Date.UTC(2026, 11, 1),
        author: { _id: `p_${id}` as Id<"profiles">, nickname: "Ryan", avatarKey: undefined, ssoAvatarUrl: undefined },
        canDelete: false,
        ...overrides,
    } as MediaComment;
}

const mine = comment("c1", "Great shot", { canDelete: true });
const theirs = comment("c2", "Love it", {
    author: { _id: "p_alex" as Id<"profiles">, nickname: "Alex", avatarKey: undefined, ssoAvatarUrl: undefined },
});
const reply = comment("r1", "Thanks!", { parentCommentId: mine._id, canDelete: true });

async function renderSheet(open = true) {
    return render(
        <AppThemeProvider>
            <CommentsSheet mediaId={mediaId} open={open} onClose={jest.fn()} />
        </AppThemeProvider>,
    );
}

async function post(text: string) {
    await fireEvent.changeText(screen.getByTestId("comment-input"), text);
    await fireEvent.press(screen.getByTestId("comment-send"));
}

beforeEach(() => {
    jest.clearAllMocks();
    mockComments = [mine, theirs];
});

describe("CommentsSheet", () => {
    it("renders nothing while closed", async () => {
        await renderSheet(false);
        expect(screen.queryByTestId("bottom-sheet")).toBeNull();
    });

    it("lists comments under a count", async () => {
        await renderSheet();
        expect(screen.getByRole("header", { name: "2 Comments" })).toBeTruthy();
        expect(screen.getByText("Great shot")).toBeTruthy();
        expect(screen.getByText("Love it")).toBeTruthy();
    });

    it("shows an empty state and an unavailable state", async () => {
        mockComments = [];
        const { rerender } = await renderSheet();
        expect(screen.getByText("No comments yet")).toBeTruthy();

        mockComments = null;
        await rerender(
            <AppThemeProvider>
                <CommentsSheet mediaId={mediaId} open onClose={jest.fn()} />
            </AppThemeProvider>,
        );
        expect(screen.getByText("This item is no longer available.")).toBeTruthy();
        expect(screen.queryByTestId("comment-input")).toBeNull();
    });

    it("posts a trimmed comment and clears the field", async () => {
        await renderSheet();
        await post("  Nice!  ");
        expect(mockAddComment).toHaveBeenCalledWith({ mediaId, text: "Nice!", parentCommentId: undefined });
        expect(screen.getByTestId("comment-input").props.value).toBe("");
    });

    it("doesn't post an empty comment", async () => {
        await renderSheet();
        await post("   ");
        expect(mockAddComment).not.toHaveBeenCalled();
    });

    it("replies from the Reply button, and can cancel the reply", async () => {
        await renderSheet();
        await fireEvent.press(screen.getByLabelText("Reply to Alex"));
        expect(screen.getByText(/Replying to/)).toBeTruthy();
        await fireEvent.press(screen.getByLabelText("Cancel reply"));
        expect(screen.queryByText(/Replying to/)).toBeNull();

        await fireEvent.press(screen.getByLabelText("Reply to Alex"));
        await post("Agreed");
        expect(mockAddComment).toHaveBeenCalledWith({ mediaId, text: "Agreed", parentCommentId: theirs._id });
    });

    it("attaches a reply to a reply to the top-level comment", async () => {
        mockComments = [mine, reply];
        await renderSheet();
        const [, replyMenuReply] = screen.getAllByRole("menuitem", { name: "Reply" });
        await fireEvent.press(replyMenuReply!);
        await post("Same thread");
        expect(mockAddComment).toHaveBeenCalledWith({ mediaId, text: "Same thread", parentCommentId: mine._id });
    });

    it("copies a comment's text", async () => {
        await renderSheet();
        const [, copyTheirs] = screen.getAllByRole("menuitem", { name: "Copy Text" });
        await fireEvent.press(copyTheirs!);
        expect(Clipboard.setStringAsync).toHaveBeenCalledWith("Love it");
    });

    it("offers Delete only on comments you may delete, and deletes after confirming", async () => {
        const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
        mockComments = [mine, reply, theirs];
        await renderSheet();
        expect(screen.getAllByRole("menuitem", { name: "Delete Comment" })).toHaveLength(2);

        await fireEvent.press(screen.getAllByRole("menuitem", { name: "Delete Comment" })[0]!);
        expect(alert).toHaveBeenCalledWith(
            "Delete Comment?",
            "Its replies will be deleted too. This can't be undone.",
            expect.any(Array),
        );
        expect(mockDeleteComment).not.toHaveBeenCalled();

        const buttons = alert.mock.calls[0]![2] as AlertButton[];
        buttons.find((b) => b.text === "Delete")!.onPress!();
        expect(mockDeleteComment).toHaveBeenCalledWith({ commentId: mine._id });
        alert.mockRestore();
    });
});

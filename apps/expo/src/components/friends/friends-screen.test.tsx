/* eslint-disable @typescript-eslint/no-require-imports */
import FriendsScreen from "@/src/app/(home)/friends";
import { AppThemeProvider } from "@/src/context/AppThemeContext";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Alert, type AlertButton } from "react-native";

const mockRemove = jest.fn((_args: unknown) => Promise.resolve());
const mockRespond = jest.fn((_args: unknown) => Promise.resolve());
let mockPlatform: "ios" | "android" = "ios";
const mockEntry = (id: string, nickname: string) => ({ _id: `p_${id}`, friendshipId: `f_${id}`, nickname });

jest.mock("@shutterspace/backend/convex/_generated/api", () => ({
    api: { friendships: { respondToFriendRequest: "respond", removeFriend: "remove" } },
}));
jest.mock("convex/react", () => ({
    useQuery: () => ({
        friends: [mockEntry("1", "Ada"), mockEntry("2", "Grace")],
        incoming: [mockEntry("3", "Linus")],
        outgoing: [mockEntry("4", "Ken")],
    }),
    useMutation: (name: string) => (name === "respond" ? mockRespond : mockRemove),
}));
// Jest resolves the iOS list; this also lets the Android one be rendered.
jest.mock("@/src/components/friends/friends-list", () => ({
    FriendsList: (props: object) => {
        const { FriendsList: List } = jest.requireActual(
            mockPlatform === "ios" ? "./friends-list.ios.tsx" : "./friends-list.tsx",
        );
        return <List {...props} />;
    },
}));
// Native views stand in as plain ones; a swipe action or menu item is a button inside its row.
jest.mock("@expo/ui", () => {
    const { Text, View } = require("react-native");
    const Section = ({ title, children }: any) => (
        <View>
            <Text>{title}</Text>
            {children}
        </View>
    );
    return {
        Host: View,
        RNHostView: View,
        Text,
        FieldGroup: Object.assign(({ children }: any) => <View>{children}</View>, { Section, SectionFooter: View }),
    };
});
jest.mock("@expo/ui/swift-ui", () => {
    const { Pressable, Text, View } = require("react-native");
    const Plain = ({ children }: any) => <View>{children}</View>;
    return {
        HStack: Plain,
        VStack: Plain,
        ZStack: Plain,
        List: Plain,
        Section: Plain,
        RNHostView: Plain,
        Spacer: () => null,
        Text: ({ children }: any) => <Text>{children}</Text>,
        Button: ({ label, onPress }: any) => <Pressable accessibilityLabel={label} onPress={onPress} />,
        SwipeActions: Object.assign(Plain, {
            Actions: ({ edge, children }: any) => <View testID={`swipe-${edge}`}>{children}</View>,
        }),
    };
});
jest.mock("@expo/ui/swift-ui/modifiers", () => new Proxy({}, { get: () => () => ({}) }));
jest.mock("@expo/ui/jetpack-compose", () => {
    const { Pressable, Text, View } = require("react-native");
    const Plain = ({ children }: any) => <View>{children}</View>;
    const Button = ({ children, onClick }: any) => <Pressable onPress={onClick}>{children}</Pressable>;
    const Slots = { Trigger: Plain, Items: Plain, Text: Plain, LeadingIcon: Plain, TrailingIcon: Plain };
    return {
        Row: Plain,
        Column: Plain,
        IconButton: Button,
        FilledIconButton: Button,
        TextButton: Button,
        Icon: ({ contentDescription }: any) => <View accessibilityLabel={contentDescription} />,
        Text: ({ children }: any) => <Text>{children}</Text>,
        DropdownMenu: Object.assign(({ children }: any) => <View>{children}</View>, Slots),
        DropdownMenuItem: Object.assign(
            ({ children, onClick }: any) => <Pressable onPress={onClick}>{children}</Pressable>,
            Slots,
        ),
    };
});
jest.mock("@expo/ui/jetpack-compose/modifiers", () => new Proxy({}, { get: () => () => ({}) }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ bottom: 0 }) }));
jest.mock("expo-haptics", () => ({
    selectionAsync: jest.fn(),
    notificationAsync: jest.fn(),
    NotificationFeedbackType: {},
}));
jest.mock("@/src/components/PlatformIcon/toolbar-icon", () => ({ toolbarIcon: (name: string) => name }));
jest.mock("@/src/components/PlatformIcon/image-icon", () => ({ imageIcon: (name: string) => name }));
jest.mock("@/src/components/Avatar", () => () => null);
jest.mock("@/src/components/toolbars", () => ({ FriendsToolbar: () => null }));
jest.mock("@/src/components/friends/friend-code-sheet", () => ({ FriendCodeSheet: () => null }));

describe.each(["ios", "android"] as const)("FriendsScreen on %s", (platform) => {
    let alert: jest.SpyInstance;

    beforeEach(async () => {
        jest.clearAllMocks();
        mockPlatform = platform;
        alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
        await render(<FriendsScreen />, { wrapper: AppThemeProvider });
    });

    // One per friend, in order: requests and sent rows have no Remove.
    const removeButtons = () =>
        platform === "ios" ? screen.getAllByLabelText("Remove Friend") : screen.getAllByText("Remove Friend");
    const alertButton = (text: string) =>
        (alert.mock.calls[0][2] as AlertButton[]).find((button) => button.text === text);

    it("asks before removing, and removes the friend once confirmed", async () => {
        expect(removeButtons()).toHaveLength(2);
        await fireEvent.press(removeButtons()[1]);

        expect(alert).toHaveBeenCalledWith("Remove Grace?", expect.any(String), expect.any(Array));
        expect(mockRemove).not.toHaveBeenCalled();

        alertButton("Remove")?.onPress?.();
        expect(mockRemove).toHaveBeenCalledWith({ friendshipId: "f_2" });
    });

    it("keeps the friend when cancelled", async () => {
        await fireEvent.press(removeButtons()[0]);
        alertButton("Cancel")?.onPress?.();
        expect(mockRemove).not.toHaveBeenCalled();
    });

    it("answers requests and cancels sent ones", async () => {
        await fireEvent.press(screen.getByLabelText("Accept Linus"));
        expect(mockRespond).toHaveBeenLastCalledWith({ friendshipId: "f_3", accept: true });
        await fireEvent.press(screen.getByLabelText("Decline Linus"));
        expect(mockRespond).toHaveBeenLastCalledWith({ friendshipId: "f_3", accept: false });
        await fireEvent.press(platform === "ios" ? screen.getByLabelText("Cancel") : screen.getByText("Cancel"));
        expect(mockRemove).toHaveBeenCalledWith({ friendshipId: "f_4" });
    });
});

it("reveals Remove on a left swipe on iOS", async () => {
    mockPlatform = "ios";
    await render(<FriendsScreen />, { wrapper: AppThemeProvider });
    expect(screen.getAllByTestId("swipe-trailing")).toHaveLength(2);
});

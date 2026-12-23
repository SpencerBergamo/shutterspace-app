/* eslint-disable @typescript-eslint/no-require-imports */
import { AppThemeProvider } from "@/src/context/AppThemeContext";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import * as Clipboard from "expo-clipboard";
import { router } from "expo-router";
import { Platform, Share } from "react-native";
import { FriendCodeSheet } from "./friend-code-sheet";

const mockEnsureShareCode = jest.fn(() => Promise.resolve("ABCD2345"));
let mockProfile: { nickname: string; shareCode?: string } | undefined;
type Permission = { granted: boolean; canAskAgain: boolean } | null;
let mockPermission: Permission;
const mockRequestPermission = jest.fn();
let mockIsDevice = true;
let mockScan: ((result: { data: string; type: string }) => void) | undefined;

jest.mock("convex/react", () => ({
    useQuery: () => mockProfile,
    useMutation: () => mockEnsureShareCode,
}));
jest.mock("expo-camera", () => {
    const { View } = require("react-native");
    return {
        useCameraPermissions: () => [mockPermission, mockRequestPermission],
        CameraView: ({ onBarcodeScanned }: { onBarcodeScanned: typeof mockScan }) => {
            mockScan = onBarcodeScanned;
            return <View testID="camera" />;
        },
    };
});
jest.mock("expo-device", () => ({
    get isDevice() {
        return mockIsDevice;
    },
}));
jest.mock("react-native-reanimated", () => {
    const { View } = require("react-native");
    return {
        __esModule: true,
        default: { View },
        Easing: { out: () => () => 0, cubic: () => 0 },
        useSharedValue: (value: number) => ({ value }),
        useAnimatedStyle: () => ({}),
        withTiming: (value: number) => value,
    };
});
jest.mock("@/src/components/sheets/fitted-sheet", () => {
    const { View } = require("react-native");
    return {
        FittedSheet: ({ isPresented, children }: { isPresented: boolean; children: React.ReactNode }) =>
            isPresented ? <View testID="bottom-sheet">{children}</View> : null,
    };
});
jest.mock("react-native-qrcode-svg", () => {
    const { Text } = require("react-native");
    return ({ value }: { value: string }) => <Text testID="qr-value">{value}</Text>;
});
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn() }));
jest.mock("expo-file-system", () => ({ File: jest.fn(), Paths: { cache: "cache" } }));
jest.mock("expo-media-library", () => ({ Asset: { create: jest.fn() }, requestPermissionsAsync: jest.fn() }));
jest.mock("expo-haptics", () => ({
    impactAsync: jest.fn(),
    selectionAsync: jest.fn(),
    notificationAsync: jest.fn(),
    ImpactFeedbackStyle: {},
    NotificationFeedbackType: {},
}));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 34, left: 0, right: 0 }) }));
jest.mock("@/src/components/PlatformIcon/platform-icon", () => () => null);

const onClose = jest.fn();
const link = "https://shutterspace.app/shareId/ABCD2345";

async function renderSheet(open = true) {
    return render(
        <AppThemeProvider>
            <FriendCodeSheet open={open} onClose={onClose} />
        </AppThemeProvider>,
    );
}

const openScanner = () => fireEvent.press(screen.getByTestId("scanner-toggle"));
const scan = (data: string) => act(() => mockScan?.({ data, type: "qr" }));

beforeEach(() => {
    jest.clearAllMocks();
    jest.useRealTimers();
    mockScan = undefined;
    mockIsDevice = true;
    mockPermission = { granted: true, canAskAgain: true };
    mockProfile = { nickname: "Sam", shareCode: "ABCD2345" };
});

describe("FriendCodeSheet: my code", () => {
    it("renders nothing while closed", async () => {
        await renderSheet(false);
        expect(screen.queryByTestId("bottom-sheet")).toBeNull();
    });

    it("encodes the share link, with share, copy and download below it", async () => {
        await renderSheet();
        expect(screen.getByTestId("qr-value").props.children).toBe(link);
        expect(screen.getByRole("button", { name: "Share" })).toBeTruthy();
        expect(screen.getByRole("button", { name: "Copy Link" })).toBeTruthy();
        expect(screen.getByRole("button", { name: "Download" })).toBeTruthy();
        expect(screen.queryByTestId("camera")).toBeNull();
    });

    it("creates a share code for a profile that has none", async () => {
        mockProfile = { nickname: "Sam" };
        await renderSheet();
        expect(mockEnsureShareCode).toHaveBeenCalledTimes(1);
        expect(screen.queryByTestId("qr-value")).toBeNull();
    });

    it("copies and shares the link", async () => {
        const share = jest.spyOn(Share, "share").mockResolvedValue({ action: "sharedAction" });
        await renderSheet();
        await fireEvent.press(screen.getByTestId("friend-code-copy"));
        expect(Clipboard.setStringAsync).toHaveBeenCalledWith(link);
        await fireEvent.press(screen.getByTestId("friend-code-share"));
        // Exact match: the link must not also appear in the text, or it's sent twice.
        expect(share).toHaveBeenCalledWith({ message: "Add me on Shutterspace", url: link });
    });

    it("puts the link in the text on Android, which ignores `url`", async () => {
        const share = jest.spyOn(Share, "share").mockResolvedValue({ action: "sharedAction" });
        const os = jest.replaceProperty(Platform, "OS", "android");
        try {
            await renderSheet();
            await fireEvent.press(screen.getByTestId("friend-code-share"));
            expect(share).toHaveBeenCalledWith({ message: `Add me on Shutterspace: ${link}` });
        } finally {
            os.restore();
        }
    });
});

describe("FriendCodeSheet: scanner", () => {
    it("opens the camera from the top-left button, and closes it again", async () => {
        jest.useFakeTimers();
        await renderSheet();
        await openScanner();
        expect(screen.getByTestId("camera")).toBeTruthy();
        expect(screen.getByRole("button", { name: "Back" })).toBeTruthy();

        await openScanner();
        // Kept through the closing animation, then unmounted so the camera turns off.
        expect(screen.getByTestId("camera")).toBeTruthy();
        await act(() => jest.runAllTimers());
        expect(screen.queryByTestId("camera")).toBeNull();
    });

    it("shows edge marks instead of a feed in the simulator", async () => {
        mockIsDevice = false;
        await renderSheet();
        await openScanner();
        expect(screen.getByTestId("scanner-simulator")).toBeTruthy();
        expect(screen.queryByTestId("camera")).toBeNull();
    });

    it("asks for camera access when opening the scanner", async () => {
        mockPermission = { granted: false, canAskAgain: true };
        await renderSheet();
        await openScanner();
        expect(mockRequestPermission).toHaveBeenCalled();
        expect(screen.getByTestId("scanner-allow-camera")).toBeTruthy();
    });

    it("closes and opens a scanned friend link once", async () => {
        jest.useFakeTimers();
        await renderSheet();
        await openScanner();
        await scan(link);
        await scan(link);
        expect(onClose).toHaveBeenCalledTimes(1);
        await act(() => jest.runAllTimers());
        expect(router.push).toHaveBeenCalledTimes(1);
        expect(router.push).toHaveBeenCalledWith({ pathname: "/(home)/shareId/[code]", params: { code: "ABCD2345" } });
    });

    it("opens a scanned album invite", async () => {
        jest.useFakeTimers();
        await renderSheet();
        await openScanner();
        await scan("https://shutterspace.app/invite/AB12cd");
        await act(() => jest.runAllTimers());
        expect(router.push).toHaveBeenCalledWith({ pathname: "/(home)/invite/[code]", params: { code: "AB12cd" } });
    });

    it("ignores other QR codes and says so", async () => {
        await renderSheet();
        await openScanner();
        await scan("https://example.com");
        expect(onClose).not.toHaveBeenCalled();
        expect(screen.getByText("That isn't a Shutterspace code.")).toBeTruthy();
    });
});

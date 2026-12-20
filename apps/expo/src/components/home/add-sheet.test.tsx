/* eslint-disable @typescript-eslint/no-require-imports */
import { AppThemeProvider } from "@/src/context/AppThemeContext";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

const mockPush = jest.fn();
const mockDismiss = jest.fn();
let mockClipboard = "";
let mockScan: ((result: { data: string; type: string }) => void) | undefined;

jest.mock("expo-router", () => ({
    router: {
        push: (...args: unknown[]) => mockPush(...args),
        dismiss: () => mockDismiss(),
    },
}));
jest.mock("expo-clipboard", () => ({ getStringAsync: async () => mockClipboard }));
jest.mock("expo-haptics", () => ({
    impactAsync: jest.fn(),
    selectionAsync: jest.fn(),
    notificationAsync: jest.fn(),
    ImpactFeedbackStyle: {},
    NotificationFeedbackType: { Error: "error" },
}));
jest.mock("expo-camera", () => {
    const { View } = require("react-native");
    return {
        useCameraPermissions: () => [{ granted: true, canAskAgain: true }, jest.fn()],
        CameraView: ({ onBarcodeScanned }: { onBarcodeScanned: typeof mockScan }) => {
            mockScan = onBarcodeScanned;
            return <View testID="camera" />;
        },
    };
});
jest.mock("expo-constants", () => ({ isDevice: true }));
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
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 34, left: 0, right: 0 }) }));
jest.mock("@/src/components/PlatformIcon/platform-icon", () => ({ __esModule: true, default: () => null }));

const AddAlbumSheet = require("@/src/app/(home)/add").default;

async function renderSheet() {
    await render(
        <AppThemeProvider>
            <AddAlbumSheet />
        </AppThemeProvider>,
    );
}

beforeEach(() => {
    mockPush.mockClear();
    mockDismiss.mockClear();
    mockClipboard = "";
    mockScan = undefined;
});

describe("Add album sheet", () => {
    it("goes to the new album form", async () => {
        await renderSheet();
        await fireEvent.press(screen.getByTestId("add-create"));
        expect(mockDismiss).toHaveBeenCalled();
        expect(mockPush).toHaveBeenCalledWith("/(home)/new-album");
    });

    it("opens the invite for a pasted link", async () => {
        await renderSheet();
        await fireEvent.changeText(screen.getByTestId("join-input"), "https://shutterspace.app/invite/AB12cd");
        await fireEvent.press(screen.getByTestId("join-submit"));
        expect(mockPush).toHaveBeenCalledWith({ pathname: "/(home)/invite/[code]", params: { code: "AB12cd" } });
    });

    it("joins straight from the clipboard", async () => {
        mockClipboard = "Come add photos! https://shutterspace.app/invite/XY98zz";
        await renderSheet();
        await fireEvent.press(screen.getByTestId("join-paste"));
        expect(mockPush).toHaveBeenCalledWith({ pathname: "/(home)/invite/[code]", params: { code: "XY98zz" } });
    });

    it("explains input it can't use instead of navigating", async () => {
        await renderSheet();
        await fireEvent.changeText(screen.getByTestId("join-input"), "https://example.com/nope");
        await fireEvent.press(screen.getByTestId("join-submit"));
        expect(mockPush).not.toHaveBeenCalled();
        expect(screen.getByText("That doesn't look like an invite link or code.")).toBeTruthy();
    });
});

describe("Add album sheet: scanner", () => {
    const openScanner = () => fireEvent.press(screen.getByTestId("scanner-toggle"));
    const scan = (data: string) => act(() => mockScan?.({ data, type: "qr" }));

    it("opens a scanned album invite", async () => {
        await renderSheet();
        await openScanner();
        await scan("https://shutterspace.app/invite/AB12cd");
        expect(mockDismiss).toHaveBeenCalled();
        expect(mockPush).toHaveBeenCalledWith({ pathname: "/(home)/invite/[code]", params: { code: "AB12cd" } });
    });

    it("rejects a friend code, which belongs in the friend code sheet", async () => {
        await renderSheet();
        await openScanner();
        await scan("https://shutterspace.app/shareId/ABCD2345");
        expect(mockPush).not.toHaveBeenCalled();
        expect(screen.getByText("That isn't an album invite code.")).toBeTruthy();
    });
});

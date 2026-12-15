/* eslint-disable @typescript-eslint/no-require-imports */
import { AppThemeProvider } from "@/src/context/AppThemeContext";
import { fireEvent, render, screen } from "@testing-library/react-native";

const mockPush = jest.fn();
const mockDismiss = jest.fn();
let mockClipboard = "";

jest.mock("expo-router", () => ({
    router: {
        push: (...args: unknown[]) => mockPush(...args),
        dismiss: () => mockDismiss(),
    },
}));
jest.mock("expo-clipboard", () => ({ getStringAsync: async () => mockClipboard }));
jest.mock("expo-haptics", () => ({
    selectionAsync: jest.fn(),
    notificationAsync: jest.fn(),
    NotificationFeedbackType: { Error: "error" },
}));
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

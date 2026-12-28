import { renderHook } from "@testing-library/react-native";
import { Platform } from "react-native";
import { useWordmarkFontSize } from "./use-wordmark-font-size";

let mockWindow = { width: 411, height: 800, scale: 3, fontScale: 1 };
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
    __esModule: true,
    default: () => mockWindow,
}));

const originalOS = Platform.OS;

async function sizeAt(width: number, fontScale = 1, os: typeof Platform.OS = "android") {
    Platform.OS = os;
    mockWindow = { ...mockWindow, width, fontScale };
    return (await renderHook(() => useWordmarkFontSize())).result.current;
}

afterEach(() => {
    Platform.OS = originalOS;
});

it("uses the full size when it fits", async () => {
    expect(await sizeAt(411)).toBe(20);
    expect(await sizeAt(800)).toBe(20);
});

it("shrinks on small phones and with large system text", async () => {
    expect(await sizeAt(360)).toBe(17);
    expect(await sizeAt(411, 1.3)).toBe(19);
});

it("hides the wordmark when it would be unreadable", async () => {
    expect(await sizeAt(320)).toBeNull();
});

it("leaves the iOS title alone", async () => {
    expect(await sizeAt(320, 1, "ios")).toBeUndefined();
});

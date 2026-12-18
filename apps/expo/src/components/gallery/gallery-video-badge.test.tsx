import { render } from "@testing-library/react-native";
import { GalleryVideoBadge } from "./gallery-video-badge";

jest.mock("@/src/components/PlatformIcon/platform-icon", () => {
    const { Text } = jest.requireActual("react-native");
    return { __esModule: true, default: ({ name }: { name: string }) => <Text>{`icon:${name}`}</Text> };
});

describe("GalleryVideoBadge", () => {
    it("shows the video's length", async () => {
        const { getByText, queryByText } = await render(<GalleryVideoBadge durationMs={83_400} />);
        expect(getByText("1:23")).toBeTruthy();
        expect(queryByText("icon:play")).toBeNull();
    });

    it.each([undefined, null, 0])("falls back to a play icon when the length is %p", async (durationMs) => {
        const { getByText } = await render(<GalleryVideoBadge durationMs={durationMs} />);
        expect(getByText("icon:play")).toBeTruthy();
    });
});

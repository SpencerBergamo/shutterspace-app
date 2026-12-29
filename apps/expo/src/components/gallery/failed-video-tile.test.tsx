import type { Media } from "@shutterspace/backend/types/Media";
import { act, fireEvent, render } from "@testing-library/react-native";
import { Alert } from "react-native";
import { FailedVideoTile } from "./failed-video-tile";

let mockDetails: { permissions: { delete: boolean } } | null | undefined;
const mockDeleteMedia = jest.fn();
jest.mock("convex/react", () => ({ useQuery: () => mockDetails }));
jest.mock("@/src/hooks/media/use-media-upload", () => ({ useMediaUpload: () => ({ deleteMedia: mockDeleteMedia }) }));
jest.mock("@/src/components/PlatformIcon/platform-icon", () => "PlatformIcon");
jest.mock("@/src/context/AppThemeContext", () => ({ useAppTheme: () => ({ colors: {} }) }));

const media = { _id: "m1", albumId: "a1", status: "error", errorCode: "ERR_DURATION_EXCEED_CONSTRAINT" } as unknown as Media;

describe("FailedVideoTile", () => {
    beforeEach(() => {
        mockDeleteMedia.mockReset().mockResolvedValue(undefined);
        jest.spyOn(Alert, "alert").mockReset().mockImplementation(() => {});
    });

    it("explains the failure and deletes the video", async () => {
        mockDetails = { permissions: { delete: true } };
        const { getByTestId } = await render(<FailedVideoTile media={media} />);
        await fireEvent.press(getByTestId("gallery-tile-error"));
        const [, message, buttons] = jest.mocked(Alert.alert).mock.calls[0];
        expect(message).toMatch(/longer than the limit/);
        await act(async () => buttons!.find((b) => b.text === "Delete")!.onPress!());
        expect(mockDeleteMedia).toHaveBeenCalledWith(media);
    });

    it("does nothing for members who can't delete it", async () => {
        mockDetails = { permissions: { delete: false } };
        const { getByTestId } = await render(<FailedVideoTile media={media} />);
        await fireEvent.press(getByTestId("gallery-tile-error"));
        expect(Alert.alert).not.toHaveBeenCalled();
    });
});

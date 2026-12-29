import { clearUploadProgress, setUploadProgress } from "@/src/lib/uploads/upload-progress";
import type { PendingUpload } from "@/src/store/useMediaStore";
import { act, render } from "@testing-library/react-native";
import { GalleryUploadTile } from "./gallery-upload-tile";

jest.mock("@react-native-async-storage/async-storage", () =>
    require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("@/src/hooks/media/use-media-upload", () => ({ useMediaUpload: () => ({ retry: jest.fn(), dismiss: jest.fn() }) }));
jest.mock("@/src/lib/uploads/upload-queue", () => ({ OFFLINE_REASON: "Waiting for connection" }));
jest.mock("@/src/components/PlatformIcon/platform-icon", () => "PlatformIcon");
jest.mock("@/src/context/AppThemeContext", () => ({ useAppTheme: () => ({ colors: {} }) }));
jest.mock("expo-image", () => ({ Image: () => null }));
jest.mock("expo-video-thumbnails", () => ({ getThumbnailAsync: jest.fn() }));

const upload = { assetId: "v1", uri: "ph://v1", type: "video", status: "uploading" } as PendingUpload;

describe("GalleryUploadTile progress", () => {
    afterEach(() => clearUploadProgress("v1"));

    it("shows the percentage while sending, and a spinner before and after", async () => {
        const { queryByTestId, queryByText } = await render(<GalleryUploadTile upload={upload} />);
        expect(queryByTestId("upload-progress")).toBeNull();
        await act(async () => setUploadProgress("v1", 42, 100));
        expect(queryByText("42%")).toBeTruthy();
        await act(async () => setUploadProgress("v1", 100, 100));
        expect(queryByTestId("upload-progress")).toBeNull();
    });

    it("shows the failure, not old progress, when the upload gave up", async () => {
        setUploadProgress("v1", 42, 100);
        const { queryByTestId } = await render(<GalleryUploadTile upload={{ ...upload, status: "error" }} />);
        expect(queryByTestId("upload-progress")).toBeNull();
    });
});

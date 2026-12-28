import { act, fireEvent, render } from "@testing-library/react-native";
import { useEffect } from "react";
import { Text } from "react-native";
import { useViewerChrome, ViewerChromeProvider } from "@/src/components/media-viewer/viewer-chrome";
import { ViewerItem } from "./viewer-item";

// ---- Mocks -----------------------------------------------------------------

const mockRequestVideo = jest.fn<Promise<string | undefined>, []>();
let mockRequestingVideo = false;
let mockThumbnail: string | undefined;
jest.mock("@/src/hooks/media/use-media-delivery", () => ({
    __esModule: true,
    default: () => ({
        thumbnail: mockThumbnail,
        imageCacheKey: "m1:full",
        requesting: false,
        requestingVideo: mockRequestingVideo,
        requestVideo: mockRequestVideo,
        handleImageError: jest.fn(),
    }),
}));

const mockInvalidate = jest.fn(async () => undefined);
let mockExpiresAt: number | undefined;
jest.mock("@/src/lib/mediaDeliveryCache", () => ({
    invalidateDeliveryEntry: (...args: unknown[]) => mockInvalidate(...(args as [])),
    peekDeliveryEntry: () => (mockExpiresAt === undefined ? undefined : { url: "u", expiresAt: mockExpiresAt }),
    videoPlaybackKey: (id: string) => `video:${id}`,
}));

const mockPlayer = {
    loop: true,
    play: jest.fn(),
    pause: jest.fn(),
    replaceAsync: jest.fn(async (_source: { uri: string }) => undefined),
};
jest.mock("expo-video", () => ({
    useVideoPlayer: (_source: unknown, setup?: (p: typeof mockPlayer) => void) => {
        setup?.(mockPlayer);
        return mockPlayer;
    },
    // Reports a first frame right away (unless a test holds it back).
    VideoView: ({ onFirstFrameRender }: { onFirstFrameRender?: () => void }) => {
        const { useEffect: useMountEffect } = jest.requireActual("react");
        useMountEffect(() => {
            if (mockAutoFirstFrame) onFirstFrameRender?.();
            else mockFirstFrame = onFirstFrameRender;
        }, []);
        return null;
    },
}));

let mockAutoFirstFrame = true;
let mockFirstFrame: (() => void) | undefined;

type StatusListener = (event: { status: string; error?: { message: string } }) => void;
let mockStatusListener: StatusListener | undefined;
jest.mock("expo", () => ({
    useEventListener: (_player: unknown, event: string, listener: StatusListener) => {
        if (event === "statusChange") mockStatusListener = listener;
    },
}));

jest.mock("expo-image", () => ({ Image: () => null }));

jest.mock("react-native-gesture-handler", () => {
    const chain: Record<string, unknown> = new Proxy({}, { get: () => () => chain });
    return {
        Gesture: new Proxy({}, { get: () => () => chain }),
        GestureDetector: ({ children }: { children: React.ReactNode }) => children,
    };
});

jest.mock("react-native-reanimated", () => {
    const { View } = jest.requireActual("react-native");
    return {
        __esModule: true,
        default: { View },
        useSharedValue: (initial: number) => {
            let v = initial;
            return { get: () => v, set: (n: number) => { v = n; }, value: initial };
        },
        useAnimatedStyle: () => ({}),
        withTiming: (v: number) => v,
        runOnJS: (fn: unknown) => fn,
        FadeIn: { duration: () => undefined },
        FadeOut: { duration: () => undefined },
    };
});

// Custom playback controls (native SwiftUI slider) aren't under test here.
jest.mock("@/src/components/Camera/video-playback-controls", () => ({ __esModule: true, default: () => null }));
let mockPlaying = false;
const mockPlaybackPlay = jest.fn();
const mockPlaybackPause = jest.fn();
jest.mock("@/src/components/Camera/use-playback", () => ({
    usePlayerPlayback: () => ({
        playing: mockPlaying,
        currentTime: 0,
        duration: 0,
        play: mockPlaybackPlay,
        pause: mockPlaybackPause,
        seek: jest.fn(),
    }),
}));
jest.mock("react-native-safe-area-context", () => ({
    useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

// ---- Helpers ---------------------------------------------------------------

const video = {
    _id: "m1",
    albumId: "a1",
    identifier: { type: "video", videoUid: "uid1" },
    status: "ready",
} as never;

function deferred<T>() {
    let resolve!: (v: T) => void;
    const promise = new Promise<T>((r) => (resolve = r));
    return { promise, resolve };
}

async function flush() {
    await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();
    });
}

async function emitStatus(event: Parameters<StatusListener>[0]) {
    await act(async () => mockStatusListener?.(event));
}

/** Renders the chrome's visibility, and can force it shown (as a tap would). */
function ChromeProbe({ show }: { show?: boolean }) {
    const chrome = useViewerChrome();
    const setVisible = chrome?.setVisible;
    useEffect(() => {
        if (show) setVisible?.(true);
    }, [show, setVisible]);
    return <Text testID="chrome">{chrome?.visible ? "shown" : "hidden"}</Text>;
}

function InViewer({ show }: { show?: boolean }) {
    return (
        <ViewerChromeProvider>
            <ViewerItem media={video} isViewable width={300} height={600} />
            <ChromeProbe show={show} />
        </ViewerChromeProvider>
    );
}

beforeEach(() => {
    jest.clearAllMocks();
    mockPlaying = false;
    mockRequestingVideo = false;
    mockThumbnail = "https://cdn/poster.jpg";
    mockAutoFirstFrame = true;
    mockFirstFrame = undefined;
    mockStatusListener = undefined;
    mockExpiresAt = undefined;
    mockRequestVideo.mockResolvedValue("https://stream/manifest/video.m3u8");
    jest.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => (console.error as jest.Mock).mockRestore());

// ---- Tests -----------------------------------------------------------------

describe("ViewerItem video playback", () => {
    it("loads nothing until the user taps play (no Stream minutes on scroll)", async () => {
        await render(<ViewerItem media={video} isViewable width={300} height={600} />);
        await flush();

        expect(mockRequestVideo).not.toHaveBeenCalled();
        expect(mockPlayer.replaceAsync).not.toHaveBeenCalled();
        expect(mockPlayer.play).not.toHaveBeenCalled();
    });

    it("tap requests the signed HLS URL, loads it and plays", async () => {
        const screen = await render(<ViewerItem media={video} isViewable width={300} height={600} />);

        await fireEvent.press(screen.getByTestId("viewer-play"));
        await flush();

        expect(mockRequestVideo).toHaveBeenCalledTimes(1);
        expect(mockPlayer.replaceAsync).toHaveBeenCalledWith({ uri: "https://stream/manifest/video.m3u8" });
        expect(mockPlayer.play).toHaveBeenCalledTimes(1);
    });

    it("pauses when swiped away", async () => {
        const screen = await render(<ViewerItem media={video} isViewable width={300} height={600} />);
        await fireEvent.press(screen.getByTestId("viewer-play"));
        await flush();
        mockPlayer.pause.mockClear();

        await screen.rerender(<ViewerItem media={video} isViewable={false} width={300} height={600} />);

        expect(mockPlayer.pause).toHaveBeenCalled();
    });

    it("doesn't start playing if swiped away while the URL is still loading", async () => {
        const pending = deferred<string | undefined>();
        mockRequestVideo.mockReturnValueOnce(pending.promise);
        const screen = await render(<ViewerItem media={video} isViewable width={300} height={600} />);

        await fireEvent.press(screen.getByTestId("viewer-play"));
        await screen.rerender(<ViewerItem media={video} isViewable={false} width={300} height={600} />);
        pending.resolve("https://stream/manifest/video.m3u8");
        await flush();

        expect(mockPlayer.play).not.toHaveBeenCalled();
    });

    it("on an expired signature, drops the cached URL, fetches a new one and retries once", async () => {
        mockRequestVideo
            .mockResolvedValueOnce("https://stream/old.m3u8")
            .mockResolvedValueOnce("https://stream/new.m3u8");
        const screen = await render(<ViewerItem media={video} isViewable width={300} height={600} />);
        await fireEvent.press(screen.getByTestId("viewer-play"));
        await flush();

        await emitStatus({ status: "error", error: { message: "Response code: 403" } });
        await flush();

        expect(mockInvalidate).toHaveBeenCalledWith("video:m1", "video_playback");
        expect(mockRequestVideo).toHaveBeenCalledTimes(2);
        expect(mockPlayer.replaceAsync).toHaveBeenLastCalledWith({ uri: "https://stream/new.m3u8" });
        expect(mockPlayer.play).toHaveBeenCalledTimes(2);

        // A second failure gives up and shows the play button again (no loop).
        await emitStatus({ status: "error", error: { message: "Response code: 403" } });
        await flush();
        expect(mockRequestVideo).toHaveBeenCalledTimes(2);
        expect(screen.getByTestId("viewer-play")).toBeTruthy();
    });

    it("retries when the cached URL has expired even if the error text isn't an auth error", async () => {
        mockExpiresAt = Date.now() - 1000;
        const screen = await render(<ViewerItem media={video} isViewable width={300} height={600} />);
        await fireEvent.press(screen.getByTestId("viewer-play"));
        await flush();

        await emitStatus({ status: "error", error: { message: "The operation could not be completed" } });
        await flush();

        expect(mockRequestVideo).toHaveBeenCalledTimes(2);
    });

    it("doesn't retry other playback errors", async () => {
        mockExpiresAt = Date.now() + 60 * 60_000;
        const screen = await render(<ViewerItem media={video} isViewable width={300} height={600} />);
        await fireEvent.press(screen.getByTestId("viewer-play"));
        await flush();

        await emitStatus({ status: "error", error: { message: "Decoder failed" } });
        await flush();

        expect(mockInvalidate).not.toHaveBeenCalled();
        expect(mockRequestVideo).toHaveBeenCalledTimes(1);
        expect(screen.getByTestId("viewer-play")).toBeTruthy();
    });
});

describe("ViewerItem video chrome", () => {
    it("hides all the chrome when the user starts the video", async () => {
        const screen = await render(<InViewer />);
        expect(screen.getByTestId("chrome").props.children).toBe("shown");

        await fireEvent.press(screen.getByTestId("viewer-play"));
        await flush();

        expect(screen.getByTestId("chrome").props.children).toBe("hidden");
        expect(screen.queryByTestId("viewer-video-controls")).toBeNull();
        expect(screen.queryByTestId("viewer-play-pause")).toBeNull();
    });

    it("a tap while playing shows the scrub bar and a centred pause button", async () => {
        const screen = await render(<InViewer />);
        await fireEvent.press(screen.getByTestId("viewer-play"));
        await flush();
        mockPlaying = true;
        await screen.rerender(<InViewer show />);

        expect(screen.getByTestId("chrome").props.children).toBe("shown");
        expect(screen.getByTestId("viewer-video-controls")).toBeTruthy();
        const center = screen.getByTestId("viewer-play-pause");
        expect(center.props.accessibilityLabel).toBe("Pause video");

        await fireEvent.press(center);
        expect(mockPlaybackPause).toHaveBeenCalledTimes(1);
    });

    it("brings the chrome back when playback stops, and play from the centre hides it again", async () => {
        const screen = await render(<InViewer />);
        await fireEvent.press(screen.getByTestId("viewer-play"));
        await flush();
        mockPlaying = true;
        await screen.rerender(<InViewer />);
        expect(screen.getByTestId("chrome").props.children).toBe("hidden");

        // Paused (or reached the end).
        mockPlaying = false;
        await screen.rerender(<InViewer />);
        expect(screen.getByTestId("chrome").props.children).toBe("shown");

        await fireEvent.press(screen.getByTestId("viewer-play-pause"));
        expect(mockPlaybackPlay).toHaveBeenCalledTimes(1);
        expect(screen.getByTestId("chrome").props.children).toBe("hidden");
    });
});

describe("ViewerItem video loading", () => {
    it("draws no spinner behind the play button while the poster loads", async () => {
        mockThumbnail = undefined;
        const screen = await render(<ViewerItem media={video} isViewable width={300} height={600} />);

        expect(screen.queryByTestId("viewer-poster-loading")).toBeNull();
        expect(screen.getByTestId("viewer-play").props.accessibilityLabel).toBe("Play video");
    });

    it("shows a spinner in the play button while the video URL is requested", async () => {
        mockRequestingVideo = true;
        const screen = await render(<ViewerItem media={video} isViewable width={300} height={600} />);

        expect(screen.getByTestId("viewer-play-loading")).toBeTruthy();
        expect(screen.getByTestId("viewer-play").props.accessibilityLabel).toBe("Loading video");
    });

    it("shows loading, even with the chrome hidden, until the first frame renders", async () => {
        mockAutoFirstFrame = false;
        const screen = await render(<InViewer />);
        await fireEvent.press(screen.getByTestId("viewer-play"));
        await flush();

        expect(screen.getByTestId("chrome").props.children).toBe("hidden");
        expect(screen.getByTestId("viewer-play-pause-loading")).toBeTruthy();

        await act(async () => mockFirstFrame?.());
        expect(screen.queryByTestId("viewer-play-pause-loading")).toBeNull();
        expect(screen.queryByTestId("viewer-play-pause")).toBeNull();
    });

    it("shows loading while the player buffers, and play/pause once it's ready", async () => {
        const screen = await render(<InViewer />);
        await fireEvent.press(screen.getByTestId("viewer-play"));
        await flush();

        await emitStatus({ status: "loading" });
        expect(screen.getByTestId("viewer-play-pause-loading")).toBeTruthy();

        await emitStatus({ status: "readyToPlay" });
        expect(screen.queryByTestId("viewer-play-pause-loading")).toBeNull();
    });
});

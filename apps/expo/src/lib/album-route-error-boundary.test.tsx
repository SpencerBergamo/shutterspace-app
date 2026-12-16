import { ConvexError } from "convex/values";
import { renderRouter } from "expo-router/testing-library";
import { Text } from "react-native";

// The album routes' provider subscribes to Convex; the boundary under test doesn't need it.
jest.mock("@/src/context/AlbumGalleryContext", () => ({
    AlbumGalleryProvider: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock("@/src/context/AppThemeContext", () => ({
    useAppTheme: () => ({ colors: { background: "#fff", text: "#000", primary: "#08a" } }),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { AlbumErrorBoundary } = require("@/src/components/albums/album-route");

function Throws({ error }: { error: unknown }): never {
    throw error;
}

function routes(error: unknown) {
    return {
        "(home)/index": () => <Text>Albums</Text>,
        // Each album route exports the shared boundary as its ErrorBoundary.
        "(home)/album/[id]/index": { default: () => <Throws error={error} />, ErrorBoundary: AlbumErrorBoundary },
        "(home)/album/[id]/media/[mediaId]": {
            default: () => <Throws error={error} />,
            ErrorBoundary: AlbumErrorBoundary,
        },
        "(home)/album/[id]/settings": { default: () => <Text>Settings</Text>, ErrorBoundary: AlbumErrorBoundary },
    };
}

describe("album route ErrorBoundary", () => {
    // React logs caught render errors; keep test output readable.
    let consoleError: jest.SpyInstance;
    beforeEach(() => {
        consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
    });
    afterEach(() => consoleError.mockRestore());

    it("shows a no-access screen when a non-member opens an album link", async () => {
        const screen = await renderRouter(routes(new ConvexError("You are not a member of this album")), {
            initialUrl: "/album/a1",
        });
        expect(await screen.findByText("Album unavailable")).toBeTruthy();
        expect(screen.queryByText("Try Again")).toBeNull();
        expect(screen.getByText("Go Home")).toBeTruthy();
    });

    it("shows the same screen for a shared photo link in an album the viewer can't access", async () => {
        const screen = await renderRouter(routes(new ConvexError("You are not a member of this album")), {
            initialUrl: "/album/a1/media/m1",
        });
        expect(await screen.findByText("Album unavailable")).toBeTruthy();
    });

    it("offers a retry for other failures", async () => {
        const screen = await renderRouter(routes(new Error("Network request failed")), { initialUrl: "/album/a1" });
        expect(await screen.findByText("Something went wrong")).toBeTruthy();
        expect(screen.getByText("Try Again")).toBeTruthy();
    });
});

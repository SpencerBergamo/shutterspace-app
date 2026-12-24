import { generateThumbnail, THUMBNAIL_LONG_EDGE, thumbnailResize } from "./thumbnail";

type FakeImage = { width: number; height: number; saveAsync: jest.Mock; release: jest.Mock };

const mockResize = jest.fn();
let mockDecoded: FakeImage;
let mockResized: FakeImage;

function fakeImage(width: number, height: number, uri: string): FakeImage {
    return {
        width,
        height,
        saveAsync: jest.fn(async () => ({ uri, width, height })),
        release: jest.fn(),
    };
}

jest.mock("expo-image-manipulator", () => ({
    SaveFormat: { JPEG: "jpeg" },
    ImageManipulator: {
        // manipulate(uri) decodes the source; manipulate(imageRef) resizes it.
        manipulate: jest.fn((source: unknown) => {
            const isDecode = typeof source === "string";
            const ctx = {
                resize: (size: unknown) => {
                    mockResize(size);
                    return ctx;
                },
                renderAsync: jest.fn(async () => (isDecode ? mockDecoded : mockResized)),
                release: jest.fn(),
            };
            return ctx;
        }),
    },
}));

jest.mock("expo-file-system", () => ({
    File: jest.fn().mockImplementation(() => ({ size: 42_000 })),
}));

beforeEach(() => {
    mockResize.mockClear();
});

describe("thumbnailResize", () => {
    it("constrains the long edge and never upscales", () => {
        expect(thumbnailResize(4032, 3024)).toEqual({ width: THUMBNAIL_LONG_EDGE });
        expect(thumbnailResize(3024, 4032)).toEqual({ height: THUMBNAIL_LONG_EDGE });
        expect(thumbnailResize(1200, 900)).toBeNull();
    });
});

describe("generateThumbnail", () => {
    it("sizes a portrait by its height, using the upright decoded image", async () => {
        // An EXIF-rotated portrait: the picker may report 4032×3024, but the decoded
        // (orientation-corrected) image is 3024×4032.
        mockDecoded = fakeImage(3024, 4032, "file:///decoded.jpg");
        mockResized = fakeImage(900, 1200, "file:///thumb.jpg");

        const result = await generateThumbnail("file:///photo.heic");

        expect(mockResize).toHaveBeenCalledWith({ height: THUMBNAIL_LONG_EDGE });
        expect(result).toEqual({ uri: "file:///thumb.jpg", size: 42_000 });
        expect(mockResized.saveAsync).toHaveBeenCalledWith({ format: "jpeg", compress: 0.7 });
        expect(mockDecoded.release).toHaveBeenCalled();
        expect(mockResized.release).toHaveBeenCalled();
    });

    it("sizes a landscape by its width", async () => {
        mockDecoded = fakeImage(4032, 3024, "file:///decoded.jpg");
        mockResized = fakeImage(1200, 900, "file:///thumb.jpg");

        await generateThumbnail("file:///photo.jpg");

        expect(mockResize).toHaveBeenCalledWith({ width: THUMBNAIL_LONG_EDGE });
    });

    it("re-encodes small images without resizing", async () => {
        mockDecoded = fakeImage(320, 240, "file:///small.jpg");

        const result = await generateThumbnail("file:///small.png");

        expect(mockResize).not.toHaveBeenCalled();
        expect(result.uri).toBe("file:///small.jpg");
        expect(mockDecoded.saveAsync).toHaveBeenCalledWith({ format: "jpeg", compress: 0.7 });
    });
});

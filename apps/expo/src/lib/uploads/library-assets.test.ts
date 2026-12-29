import { baseFilename } from "@/src/utils/mediaHelper";
import { Asset } from "expo-media-library";
import { File } from "expo-file-system";
import { libraryAssetKey, prepareLibraryAsset } from "./library-assets";

jest.mock("expo-media-library", () => ({ Asset: jest.fn(), MediaType: { IMAGE: "image", VIDEO: "video" } }));
jest.mock("expo-file-system", () => ({ File: jest.fn(), Paths: { cache: "file:///cache" } }));

jest.mock("expo-crypto", () => ({ randomUUID: () => "uuid" }));

describe("libraryAssetKey", () => {
    it("drops the ph:// scheme so iOS ids match what expo-image-picker stored", () => {
        expect(libraryAssetKey("ph://ABC-123/L0/001")).toBe("ABC-123/L0/001");
    });

    it("keeps Android MediaStore URIs as they are", () => {
        expect(libraryAssetKey("content://media/external/images/media/42")).toBe(
            "content://media/external/images/media/42",
        );
    });
});

describe("baseFilename", () => {
    it.each([
        ["IMG_0001.HEIC", "IMG_0001"],
        ["trip.final.mov", "trip.final"],
        ["no-extension", "no-extension"],
        [".hidden", ".hidden"],
    ])("%s → %s", (name, expected) => {
        expect(baseFilename(name)).toBe(expected);
    });
});

describe("prepareLibraryAsset", () => {
    const copy = jest.fn();
    let size: number;
    let infoOverrides: object;
    const libraryUri = "file:///var/mobile/Media/DCIM/100APPLE/IMG_0001.PNG";

    beforeEach(() => {
        size = 1234;
        infoOverrides = {};
        copy.mockReset().mockResolvedValue(undefined);
        jest.spyOn(console, "warn").mockImplementation(() => {});
        jest.mocked(Asset).mockImplementation((() => ({
            getInfo: async () => ({
                id: "ph://A/L0/001", uri: libraryUri, filename: "IMG_0001.PNG", mediaType: "image", width: 10, height: 20, ...infoOverrides,
            }),
        })) as never);
        jest.mocked(File).mockImplementation(((...parts: string[]) => ({
            uri: parts.join("/"),
            info: () => ({ exists: true, size }),
            copy: (to: { uri: string }) => copy(parts.join("/"), to.uri),
        })) as never);
    });
    afterEach(() => jest.restoreAllMocks());

    it("copies the library file into the cache and uploads the copy", async () => {
        const result = await prepareLibraryAsset("ph://A/L0/001");
        expect(copy).toHaveBeenCalledWith(libraryUri, "file:///cache/upload-uuid.PNG");
        expect(result).toMatchObject({
            ok: true,
            asset: { assetId: "A/L0/001", uri: "file:///cache/upload-uuid.PNG", extension: "png", mimeType: "image/png" },
        });
    });

    it("doesn't copy a file over the size limit", async () => {
        size = 20_000_000;
        expect((await prepareLibraryAsset("ph://A/L0/001")).ok).toBe(false);
        expect(copy).not.toHaveBeenCalled();
    });

    it("doesn't copy a video over the length limit, and says why", async () => {
        infoOverrides = { filename: "IMG_0002.MOV", mediaType: "video", duration: 301_000 };
        expect(await prepareLibraryAsset("ph://A/L0/001")).toMatchObject({ ok: false, reason: "Videos can be up to 5 minutes long." });
        expect(copy).not.toHaveBeenCalled();
        infoOverrides = { filename: "IMG_0002.MOV", mediaType: "video", duration: 300_400 };
        expect((await prepareLibraryAsset("ph://A/L0/001")).ok).toBe(true);
    });

    it("keeps the underlying error when the copy fails", async () => {
        copy.mockRejectedValue(new Error("no permission"));
        expect(await prepareLibraryAsset("ph://A/L0/001")).toMatchObject({ ok: false, detail: "no permission" });
    });
});

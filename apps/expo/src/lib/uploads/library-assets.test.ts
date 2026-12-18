import { baseFilename } from "@/src/utils/mediaHelper";
import { libraryAssetKey } from "./library-assets";

jest.mock("expo-media-library", () => ({ Asset: jest.fn(), MediaType: {} }));
jest.mock("expo-file-system", () => ({ File: jest.fn() }));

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

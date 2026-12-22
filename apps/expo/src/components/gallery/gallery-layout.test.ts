import {
    COLUMN_GAP,
    getFirstMediaPageSize,
    getGalleryCellFrame,
    getGalleryTileSize,
    getGalleryTileX,
} from "./gallery-layout";

describe("gallery-layout", () => {
    it("sizes square tiles to the list, leaving room for the column gaps", () => {
        expect(getGalleryTileSize(390, 3)).toBeCloseTo((390 - COLUMN_GAP * 2) / 3);
        expect(getGalleryTileSize(390, 4)).toBeCloseTo((390 - COLUMN_GAP * 3) / 4);
        expect(getGalleryTileSize(1024, 5)).toBeCloseTo((1024 - COLUMN_GAP * 4) / 5);
    });

    it.each([
        [390, 3],
        [390, 4],
        [1024, 5],
    ])("at %ipt and %i columns, every cell is one column wide and every gap is equal", (width, columns) => {
        const tile = getGalleryTileSize(width, columns);
        for (let index = 0; index < columns; index++) {
            const frame = getGalleryCellFrame(width, index, columns);
            // FlashList's column width, so the cell never overflows its slot.
            expect(frame.width).toBeCloseTo(width / columns);
            // What's left inside the padding is the square tile.
            expect(frame.width - frame.paddingLeft - frame.paddingRight).toBeCloseTo(tile);
            expect(frame.height).toBeCloseTo(tile + COLUMN_GAP);
            expect(frame.paddingBottom).toBe(COLUMN_GAP);
        }
        for (let index = 1; index < columns; index++) {
            const gap = getGalleryTileX(width, index, columns) - (getGalleryTileX(width, index - 1, columns) + tile);
            expect(gap).toBeCloseTo(COLUMN_GAP);
        }
        // The row is flush with both edges.
        expect(getGalleryTileX(width, 0, columns)).toBeCloseTo(0);
        expect(getGalleryTileX(width, columns - 1, columns) + tile).toBeCloseTo(width);
    });

    it("repeats the same frames on every row", () => {
        expect(getGalleryCellFrame(390, 4, 3)).toEqual(getGalleryCellFrame(390, 1, 3));
    });
});

describe("getFirstMediaPageSize", () => {
    it.each([
        ["iPhone, 3 columns", 390, 844, 3, 36],
        ["iPhone, 4 columns", 390, 844, 4, 64],
        ["iPad 11\" portrait, 5 columns", 834, 1194, 5, 70],
        ["iPad 11\" landscape, 5 columns", 1194, 834, 5, 40],
    ])("%s: about two screens of full rows", (_name, width, height, columns, expected) => {
        const size = getFirstMediaPageSize(width, height, columns);
        expect(size).toBe(expected);
        expect(size % columns).toBe(0);
    });

    it("always covers at least a screen, even in a very short window", () => {
        expect(getFirstMediaPageSize(390, 120, 3)).toBeGreaterThanOrEqual(3);
    });
});

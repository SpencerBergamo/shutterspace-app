import { getAlbumGridItemSpacing, getAlbumGridMetrics } from "./albumGridLayout";

describe("getAlbumGridMetrics", () => {
    it.each([
        // [label, width, grid columns, list columns]
        ["iPhone SE", 320, 2, 1],
        ["iPhone 16", 393, 2, 1],
        ["iPhone 16 Pro Max", 440, 2, 1],
        ["phone landscape", 690, 3, 1],
        ["iPad mini portrait", 744, 3, 2],
        ["iPad portrait", 820, 3, 2],
        ["iPad landscape", 1180, 5, 3],
        ["iPad Pro 13 landscape", 1376, 6, 3],
        ["huge window", 2400, 6, 3],
    ])("%s (%ipt): %i-up grid, %i-up list", (_label, width, gridColumns, listColumns) => {
        expect(getAlbumGridMetrics(width, "grid").columns).toBe(gridColumns);
        expect(getAlbumGridMetrics(width, "list").columns).toBe(listColumns);
    });

    it("keeps grid tiles at least the minimum width", () => {
        for (let width = 320; width <= 2000; width += 7) {
            const { columns, horizontalPadding, columnGap } = getAlbumGridMetrics(width, "grid");
            const tile = (width - horizontalPadding * 2 - columnGap * (columns - 1)) / columns;
            // Phones always get two columns, even when that dips under the minimum.
            if (columns > 2) expect(tile).toBeGreaterThanOrEqual(180);
        }
    });

    it("uses roomier margins on tablets", () => {
        expect(getAlbumGridMetrics(393, "grid")).toMatchObject({ horizontalPadding: 16, columnGap: 12 });
        expect(getAlbumGridMetrics(820, "grid")).toMatchObject({ horizontalPadding: 28, columnGap: 20 });
    });
});

describe("getAlbumGridItemSpacing", () => {
    it("matches the classic half-gap split for two columns", () => {
        expect(getAlbumGridItemSpacing(0, 2, 12)).toEqual({ paddingLeft: 0, paddingRight: 6 });
        expect(getAlbumGridItemSpacing(1, 2, 12)).toEqual({ paddingLeft: 6, paddingRight: 0 });
    });

    it.each([2, 3, 4, 5, 6])("gives %i columns equal widths and exact gaps", (columns) => {
        const gap = 20;
        const cellWidth = 100; // any value: each cell's slot is the same before padding
        const spacings = Array.from({ length: columns }, (_, index) => getAlbumGridItemSpacing(index, columns, gap));

        const contentWidths = spacings.map(({ paddingLeft, paddingRight }) => cellWidth - paddingLeft - paddingRight);
        for (const width of contentWidths) expect(width).toBeCloseTo(contentWidths[0]);

        for (let index = 0; index < columns - 1; index++) {
            expect(spacings[index].paddingRight + spacings[index + 1].paddingLeft).toBeCloseTo(gap);
        }
        expect(spacings[0].paddingLeft).toBe(0);
        expect(spacings[columns - 1].paddingRight).toBe(0);
    });

    it("wraps to the next row and ignores single columns", () => {
        expect(getAlbumGridItemSpacing(3, 3, 12)).toEqual(getAlbumGridItemSpacing(0, 3, 12));
        expect(getAlbumGridItemSpacing(5, 1, 12)).toEqual({ paddingLeft: 0, paddingRight: 0 });
    });
});

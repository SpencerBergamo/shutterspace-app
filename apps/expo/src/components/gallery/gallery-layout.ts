/** Columns on phones. */
export const NUM_COLUMNS = 3;
/** Columns on tablets (see useIsTablet). */
export const TABLET_NUM_COLUMNS = 5;
export const COLUMN_GAP = 2;
export const HORIZONTAL_PADDING = 0;

/**
 * Side of the square image inside a cell. Column gaps are subtracted so a full
 * row of tiles plus their gaps equals the list's width.
 */
export function getGalleryTileSize(listWidth: number, numColumns: number = NUM_COLUMNS): number {
    const columns = Math.max(1, numColumns);
    const inner = listWidth - HORIZONTAL_PADDING * 2;
    return (inner - COLUMN_GAP * (columns - 1)) / columns;
}

/**
 * Fixed cell box for one grid index, so FlashList lays rows out without measuring.
 *
 * FlashList gives every column exactly `width / numColumns`, so each cell is that
 * wide and the tile is shifted inside it: column `c` gets `c * gap / n` on the left
 * and the rest on the right. That leaves every tile exactly `getGalleryTileSize`
 * square with an equal `COLUMN_GAP` between all columns.
 */
export function getGalleryCellFrame(listWidth: number, index: number, numColumns: number = NUM_COLUMNS) {
    const columns = Math.max(1, numColumns);
    const column = index % columns;
    const tile = getGalleryTileSize(listWidth, columns);
    return {
        width: (listWidth - HORIZONTAL_PADDING * 2) / columns,
        height: tile + COLUMN_GAP,
        paddingLeft: (column * COLUMN_GAP) / columns,
        paddingRight: ((columns - 1 - column) * COLUMN_GAP) / columns,
        paddingBottom: COLUMN_GAP,
    };
}

/** Left edge of the tile (not the cell) at `index`, from the list's leading edge. */
export function getGalleryTileX(listWidth: number, index: number, numColumns: number = NUM_COLUMNS): number {
    const columns = Math.max(1, numColumns);
    const frame = getGalleryCellFrame(listWidth, index, columns);
    return HORIZONTAL_PADDING + (index % columns) * frame.width + frame.paddingLeft;
}

/** Window height taken by the album's header and status bar, roughly. */
const GALLERY_CHROME_HEIGHT = 100;
/** Screens of tiles the first page should cover. */
const FIRST_PAGE_SCREENS = 2;

/**
 * Items in an album's first media page: about two screens of full rows for this
 * window and column count. About 36 on a 3-column phone, 64 on a 4-column phone,
 * and 70 on an iPad in portrait. Whole rows only, so the first page never ends on a
 * half-filled row.
 */
export function getFirstMediaPageSize(windowWidth: number, windowHeight: number, numColumns: number): number {
    const columns = Math.max(1, numColumns);
    const rowHeight = getGalleryTileSize(windowWidth, columns) + COLUMN_GAP;
    const visibleHeight = Math.max(rowHeight, windowHeight - GALLERY_CHROME_HEIGHT);
    const rowsPerScreen = Math.ceil(visibleHeight / rowHeight);
    return rowsPerScreen * FIRST_PAGE_SCREENS * columns;
}

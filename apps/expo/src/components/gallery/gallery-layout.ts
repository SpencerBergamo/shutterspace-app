/** Columns on phones. */
export const NUM_COLUMNS = 3;
/** Columns on tablets (see useIsTablet). */
export const TABLET_NUM_COLUMNS = 5;
export const COLUMN_GAP = 2;
export const HORIZONTAL_PADDING = 0;

/** Half the column gap applied as padding on each side of the inter-column gap. */
export function getGalleryGridItemSpacing(index: number, numColumns: number = NUM_COLUMNS) {
    const column = index % numColumns;
    const isFirstColumn = column === 0;
    const isLastColumn = column === numColumns - 1;

    return {
        paddingLeft: isFirstColumn ? 0 : COLUMN_GAP / 2,
        paddingRight: isLastColumn ? 0 : COLUMN_GAP / 2,
    };
}

export type AlbumLayoutMode = "grid" | "list";

export const HORIZONTAL_PADDING = 16;
/** Wider margins on tablets so content doesn't hug the bezel. */
export const TABLET_HORIZONTAL_PADDING = 28;
export const COLUMN_GAP = 12;
export const TABLET_COLUMN_GAP = 20;

/** A grid tile never gets narrower than this; more width means more columns, not bigger tiles. */
export const MIN_GRID_TILE_WIDTH = 180;
export const MAX_GRID_COLUMNS = 6;
/** Width at which list rows split into side-by-side columns. */
export const MIN_LIST_COLUMN_WIDTH = 320;
export const MAX_LIST_COLUMNS = 3;

export const TABLET_BREAKPOINT = 700;

export function isWideLayout(windowWidth: number): boolean {
    return windowWidth >= TABLET_BREAKPOINT;
}

export interface AlbumGridMetrics {
    columns: number;
    horizontalPadding: number;
    columnGap: number;
}

/**
 * How many columns to show for a window width. Phones get a 2-up grid and a
 * single-column list; tablets fill the space with more tiles, and list rows
 * flow into columns instead of stretching edge to edge.
 */
export function getAlbumGridMetrics(windowWidth: number, layout: AlbumLayoutMode): AlbumGridMetrics {
    const wide = isWideLayout(windowWidth);
    const horizontalPadding = wide ? TABLET_HORIZONTAL_PADDING : HORIZONTAL_PADDING;
    const columnGap = wide ? TABLET_COLUMN_GAP : COLUMN_GAP;
    const available = Math.max(0, windowWidth - horizontalPadding * 2);

    const fit = (minWidth: number) => Math.floor((available + columnGap) / (minWidth + columnGap));
    const columns =
        layout === "grid"
            ? clamp(fit(MIN_GRID_TILE_WIDTH), 2, MAX_GRID_COLUMNS)
            : wide
              ? clamp(fit(MIN_LIST_COLUMN_WIDTH), 1, MAX_LIST_COLUMNS)
              : 1;

    return { columns, horizontalPadding, columnGap };
}

/**
 * Padding for the cell at `index` so every column ends up the same width with
 * exactly `gap` between neighbours: each cell gives up gap × (n − 1) / n,
 * split so the outer edges stay flush.
 */
export function getAlbumGridItemSpacing(index: number, columns: number, gap: number) {
    if (columns <= 1) return { paddingLeft: 0, paddingRight: 0 };
    const column = index % columns;
    return {
        paddingLeft: (gap * column) / columns,
        paddingRight: (gap * (columns - 1 - column)) / columns,
    };
}

function clamp(value: number, min: number, max: number) {
    return Math.min(max, Math.max(min, value));
}

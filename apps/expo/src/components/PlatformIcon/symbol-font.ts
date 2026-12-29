import type { FontSource } from "expo-font";

/** iOS draws icons with SF Symbols, so there's no font to load. See `symbol-font.android.ts`. */
export const SYMBOL_FONT: Record<string, FontSource> = {};

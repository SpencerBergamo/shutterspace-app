import type { FontSource } from "expo-font";
import regular from "expo-symbols/androidWeights/regular";

/**
 * The font `<PlatformIcon>` draws with, under the name `SymbolView` looks for.
 * Loaded before the first screen, because `SymbolView` is blank until it's ready.
 */
export const SYMBOL_FONT: Record<string, FontSource> = {
  [regular.name]: regular.font,
};

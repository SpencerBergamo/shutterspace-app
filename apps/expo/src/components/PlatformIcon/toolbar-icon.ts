import {
  iosIconMap,
  materialSymbolMap,
  TOOLBAR_ICON_NAMES,
  type ToolbarIconName,
} from "@/src/components/PlatformIcon/platform-icon.types";
import { Directory, File, Paths } from "expo-file-system";
import { unstable_getMaterialSymbolSourceAsync } from "expo-symbols";
import { useEffect, useState } from "react";
import { PixelRatio, Platform, type ImageSourcePropType } from "react-native";
import type { SFSymbol } from "sf-symbols-typescript";

/**
 * Icon for `Stack.Toolbar` items (Button / Menu / MenuAction), driven by the
 * same names as `<PlatformIcon>`:
 *
 * - iOS → the SF Symbol name.
 * - Android → a Material Symbol (`materialSymbolMap`) drawn to a PNG by
 *   expo-symbols. Native toolbars on Android only accept an
 *   `ImageSourcePropType` (SF Symbols are dropped). Glyphs are drawn white; the
 *   toolbar tints them.
 *
 * Each PNG's path follows from its symbol, so this lookup is synchronous and
 * survives a hot reload. The root layout waits on `useToolbarIconsReady()`, which
 * draws any that are missing before a screen mounts.
 */
export function toolbarIcon(
  name: ToolbarIconName,
): SFSymbol | ImageSourcePropType {
  if (Platform.OS !== "android") return iosIconMap[name];
  return {
    uri: iconFile(materialSymbolMap[name]).uri,
    width: ICON_SIZE,
    height: ICON_SIZE,
    scale: PixelRatio.get(),
  };
}

type MaterialSymbol = (typeof materialSymbolMap)[ToolbarIconName];

/** Same size the expo-router NativeTabs `md` icons use. */
const ICON_SIZE = 24;

/**
 * Kept in documents, not the cache directory expo-symbols draws into: Android can
 * empty that while the app is in the background, leaving blank icons until a restart.
 * Bump the version to redraw every icon (e.g. if the symbol font or the size changes).
 */
const ICON_DIRECTORY = "toolbar-icons-v1";

const DRAW_ATTEMPTS = 3;

const iconDirectory = () => new Directory(Paths.document, ICON_DIRECTORY);

/** The pixel density is in the name because a display-size change needs sharper or smaller PNGs. */
const iconFile = (symbol: MaterialSymbol) =>
  new File(iconDirectory(), `${symbol}@${PixelRatio.get()}x.png`);

function missingSymbols(): MaterialSymbol[] {
  const symbols = new Set(
    TOOLBAR_ICON_NAMES.map((name) => materialSymbolMap[name]),
  );
  return [...symbols].filter((symbol) => !iconFile(symbol).exists);
}

async function drawIcon(symbol: MaterialSymbol): Promise<void> {
  const source = await unstable_getMaterialSymbolSourceAsync(
    symbol,
    ICON_SIZE,
    "white",
  );
  const uri = (source as { uri?: string } | null)?.uri;
  if (!uri) throw new Error(`No image for Material Symbol "${symbol}"`);
  await new File(uri).move(iconFile(symbol), { overwrite: true });
}

/** Draws the icons that aren't on disk yet. Never rejects: an icon that can't be drawn is left blank. */
async function drawMissingIcons(): Promise<void> {
  try {
    iconDirectory().create({ intermediates: true, idempotent: true });
    for (let attempt = 1; attempt <= DRAW_ATTEMPTS; attempt++) {
      const missing = missingSymbols();
      if (missing.length === 0) return;
      const results = await Promise.allSettled(missing.map(drawIcon));
      const failed = results.filter((result) => result.status === "rejected");
      if (failed.length === 0) return;
      console.warn(
        `Failed to draw ${failed.length} toolbar icons (attempt ${attempt} of ${DRAW_ATTEMPTS})`,
        failed[0].reason,
      );
    }
  } catch (error) {
    console.warn("Failed to prepare toolbar icons", error);
  }
}

let ready: boolean | null = null;
let drawing: Promise<void> | null = null;

/** Every icon is on disk, or drawing has finished. Reads the disk once per launch (and per hot reload). */
function iconsReady(): boolean {
  if (Platform.OS !== "android") return true;
  if (ready === null) {
    try {
      ready = missingSymbols().length === 0;
    } catch {
      ready = false;
    }
  }
  return ready;
}

/** True once `toolbarIcon` images can be shown. Always true off Android. */
export function useToolbarIconsReady(): boolean {
  // `ready` stays in the module, not in state: a hot reload resets the module but
  // keeps state, and a newly added icon still has to be drawn.
  const [, rerender] = useState(0);
  const isReady = iconsReady();
  useEffect(() => {
    if (isReady) return;
    let active = true;
    drawing ??= drawMissingIcons().then(() => {
      ready = true;
    });
    void drawing.then(() => {
      if (active) rerender((count) => count + 1);
    });
    return () => {
      active = false;
    };
  }, [isReady]);
  return isReady;
}

import {
  iosIconMap,
  materialSymbolMap,
  type PlatformIconName,
} from "@/src/components/PlatformIcon/platform-icon.types";
import { unstable_getMaterialSymbolSourceAsync } from "expo-symbols";
import { useEffect, useState } from "react";
import { Platform, type ImageSourcePropType } from "react-native";
import type { SFSymbol } from "sf-symbols-typescript";

/**
 * Icon for `Stack.Toolbar` items (Button / Menu / MenuAction), driven by the
 * same `PlatformIconName` keys as `<PlatformIcon>`:
 *
 * - iOS → the SF Symbol name.
 * - Android → a Material Symbol rendered to an image by expo-symbols. Native
 *   toolbars on Android only accept an `ImageSourcePropType` (SF Symbols are
 *   dropped). Glyphs are drawn white; the toolbar tints them.
 *
 * Rendering is async, so on Android the root layout waits on
 * `useToolbarIconsReady()` before mounting any screen; after that this lookup
 * is synchronous.
 */
export function toolbarIcon(name: PlatformIconName): SFSymbol | ImageSourcePropType {
  if (Platform.OS !== "android") return iosIconMap[name];
  const source = rendered.get(name);
  if (!source && __DEV__) {
    console.warn(`toolbarIcon("${name}") was used before the toolbar icons finished rendering.`);
  }
  // An empty source draws nothing rather than crashing the toolbar.
  return source ?? { uri: "" };
}

/** Same size the expo-router NativeTabs `md` icons use. */
const ICON_SIZE = 24;

const rendered = new Map<PlatformIconName, ImageSourcePropType>();
let preload: Promise<void> | null = null;
let preloaded = false;

/** Renders every toolbar icon once per launch. Android only; resolves at once elsewhere. */
export function preloadToolbarIcons(): Promise<void> {
  if (Platform.OS !== "android") return Promise.resolve();
  preload ??= Promise.all(
    (Object.keys(materialSymbolMap) as PlatformIconName[]).map(async (name) => {
      try {
        const source = await unstable_getMaterialSymbolSourceAsync(materialSymbolMap[name], ICON_SIZE, "white");
        if (source) rendered.set(name, source);
      } catch (error) {
        console.warn(`Failed to render toolbar icon "${name}"`, error);
      }
    }),
  ).then(() => {
    preloaded = true;
  });
  return preload;
}

/** True once `toolbarIcon` can be called. Always true off Android. */
export function useToolbarIconsReady(): boolean {
  const [ready, setReady] = useState(Platform.OS !== "android" || preloaded);
  useEffect(() => {
    if (ready) return;
    let active = true;
    void preloadToolbarIcons().then(() => {
      if (active) setReady(true);
    });
    return () => {
      active = false;
    };
  }, [ready]);
  return ready;
}

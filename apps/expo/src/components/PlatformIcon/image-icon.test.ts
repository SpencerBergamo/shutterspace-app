import {
  materialSymbolMap,
  type ImageIconName,
} from "@/src/components/PlatformIcon/platform-icon.types";
import { readFileSync } from "fs";
import { join } from "path";

// The drawables are written out by hand for Metro, so check them against the map PlatformIcon uses.
it("uses the same Material Symbols as PlatformIcon", () => {
  const source = readFileSync(join(__dirname, "image-icon.android.ts"), "utf8");
  const drawables = [
    ...source.matchAll(
      /(\w+): require\("@expo\/material-symbols\/(\w+)\.xml"\)/g,
    ),
  ];
  expect(drawables.length).toBeGreaterThan(0);
  for (const [, name, symbol] of drawables) {
    expect([name, symbol]).toEqual([
      name,
      materialSymbolMap[name as ImageIconName],
    ]);
  }
});

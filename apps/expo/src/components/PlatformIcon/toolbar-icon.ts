import {
  androidIconMap,
  iosIconMap,
  type PlatformIconName,
} from "@/src/components/PlatformIcon/platform-icon.types";
import { Directory, File, Paths } from "expo-file-system";
import type { LucideIcon } from "lucide-react-native";
import type { ReactElement } from "react";
import { Platform, type ImageSourcePropType } from "react-native";
import { Circle, Ellipse, Line, Path, Polygon, Polyline, Rect } from "react-native-svg";
import type { SFSymbol } from "sf-symbols-typescript";

/**
 * Icon for `Stack.Toolbar` items (Button / Menu roots), driven by the same
 * `PlatformIconName` map as `<PlatformIcon>`:
 *
 * - iOS → the SF Symbol name.
 * - Android → the Lucide icon, converted once per session into an Android
 *   vector drawable (`.xml`) in the cache dir. Native toolbars on Android only
 *   accept image sources (SF Symbols are dropped), and Compose's `Icon` renders
 *   vector drawables crisply at any density and tints them like a template.
 */
export function toolbarIcon(name: PlatformIconName): SFSymbol | ImageSourcePropType {
  if (Platform.OS !== "android") return iosIconMap[name];
  return androidVectorSource(name);
}

const cache = new Map<PlatformIconName, ImageSourcePropType>();

function androidVectorSource(name: PlatformIconName): ImageSourcePropType {
  const cached = cache.get(name);
  if (cached) return cached;

  const dir = new Directory(Paths.cache, "toolbar-icons");
  dir.create({ idempotent: true, intermediates: true });
  const file = new File(dir, `${name}.xml`);
  // Always rewrite on first use per session so icon/map changes are picked up.
  file.create({ overwrite: true });
  file.write(lucideToVectorDrawable(androidIconMap[name]));

  const source = { uri: file.uri };
  cache.set(name, source);
  return source;
}

// ---------------------------------------------------------------------------
// Lucide → Android VectorDrawable
// ---------------------------------------------------------------------------

type Attrs = Record<string, string | number | undefined>;
type SvgChild = ReactElement<Attrs>;

/** Lucide's icons are 24×24 viewBox, 2px round strokes, no fill. */
const VIEWPORT = 24;
const STROKE_WIDTH = 2;
/** Tinted by the toolbar, so the source color only needs to be opaque. */
const COLOR = "#FFFFFFFF";

function lucideToVectorDrawable(Icon: LucideIcon): string {
  // Lucide components are `forwardRef(render)` with no hooks: calling `render`
  // yields the <Svg> element whose children are the icon's shape elements.
  const svg = (Icon as unknown as { render: (props: object, ref: null) => ReactElement<{ children?: unknown }> })
    .render({}, null);
  const children = ([] as unknown[])
    .concat(svg.props.children)
    .flat(Infinity)
    .filter((child): child is SvgChild => !!child && typeof child === "object" && "props" in child);

  const paths = children
    .map((child) => {
      const pathData = shapeToPathData(child);
      if (!pathData) return null;
      const fill = child.props.fill;
      const filled = fill !== undefined && fill !== "none";
      return [
        "  <path",
        `    android:pathData="${pathData}"`,
        `    android:fillColor="${filled ? COLOR : "#00000000"}"`,
        `    android:strokeColor="${COLOR}"`,
        `    android:strokeWidth="${STROKE_WIDTH}"`,
        '    android:strokeLineCap="round"',
        '    android:strokeLineJoin="round" />',
      ].join("\n");
    })
    .filter(Boolean)
    .join("\n");

  return [
    '<vector xmlns:android="http://schemas.android.com/apk/res/android"',
    `  android:width="${VIEWPORT}dp"`,
    `  android:height="${VIEWPORT}dp"`,
    `  android:viewportWidth="${VIEWPORT}"`,
    `  android:viewportHeight="${VIEWPORT}">`,
    paths,
    "</vector>",
  ].join("\n");
}

const num = (value: string | number | undefined, fallback = 0) =>
  value === undefined ? fallback : Number(value);

function shapeToPathData({ type, props }: SvgChild): string | null {
  switch (type) {
    case Path:
      return String(props.d ?? "");
    case Line:
      return `M${num(props.x1)},${num(props.y1)}L${num(props.x2)},${num(props.y2)}`;
    case Polyline:
    case Polygon: {
      const points = String(props.points ?? "").trim().split(/[\s,]+/).map(Number);
      if (points.length < 4) return null;
      let d = `M${points[0]},${points[1]}`;
      for (let i = 2; i + 1 < points.length; i += 2) d += `L${points[i]},${points[i + 1]}`;
      return type === Polygon ? `${d}Z` : d;
    }
    case Circle:
      return ellipsePath(num(props.cx), num(props.cy), num(props.r), num(props.r));
    case Ellipse:
      return ellipsePath(num(props.cx), num(props.cy), num(props.rx), num(props.ry));
    case Rect: {
      const x = num(props.x);
      const y = num(props.y);
      const w = num(props.width);
      const h = num(props.height);
      // SVG: a missing rx/ry falls back to the other one.
      const rx = Math.min(num(props.rx, num(props.ry)), w / 2);
      const ry = Math.min(num(props.ry, num(props.rx)), h / 2);
      if (!rx || !ry) return `M${x},${y}h${w}v${h}h${-w}Z`;
      return (
        `M${x + rx},${y}h${w - 2 * rx}` +
        `a${rx},${ry} 0 0 1 ${rx},${ry}v${h - 2 * ry}` +
        `a${rx},${ry} 0 0 1 ${-rx},${ry}h${-(w - 2 * rx)}` +
        `a${rx},${ry} 0 0 1 ${-rx},${-ry}v${-(h - 2 * ry)}` +
        `a${rx},${ry} 0 0 1 ${rx},${-ry}Z`
      );
    }
    default:
      return null;
  }
}

function ellipsePath(cx: number, cy: number, rx: number, ry: number) {
  return (
    `M${cx - rx},${cy}` +
    `a${rx},${ry} 0 1 0 ${2 * rx},0` +
    `a${rx},${ry} 0 1 0 ${-2 * rx},0Z`
  );
}

import {
  iosIconMap,
  type ImageIconName,
} from "@/src/components/PlatformIcon/platform-icon.types";
import type { ImageSourcePropType } from "react-native";
import type { SFSymbol } from "sf-symbols-typescript";

/**
 * Icon for native slots outside `Stack.Toolbar` (`MenuView` actions, `@expo/ui`
 * icons), driven by the same names as `<PlatformIcon>`: the SF Symbol name here, a
 * bundled vector drawable in `image-icon.android.ts`.
 */
export function imageIcon(name: ImageIconName): SFSymbol | ImageSourcePropType {
  return iosIconMap[name];
}

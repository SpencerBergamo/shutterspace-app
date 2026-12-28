import {
  iosIconMap,
  materialSymbolMap,
  type PlatformIconProps,
} from "@/src/components/PlatformIcon/platform-icon.types";
import { SymbolView } from "expo-symbols";
import { Platform, useWindowDimensions, View } from "react-native";

/** An SF Symbol on iOS, a Material Symbol on Android. */
export default function PlatformIcon({
  name,
  size = 24,
  color = "black",
}: PlatformIconProps) {
  const { fontScale } = useWindowDimensions();
  const symbol = {
    ios: iosIconMap[name],
    android: materialSymbolMap[name],
    web: materialSymbolMap[name],
  };

  if (Platform.OS !== "android" || fontScale === 1) {
    return <SymbolView name={symbol} size={size} tintColor={color} />;
  }

  // SymbolView draws Android icons as text, which grows with the system font size.
  // Ask for a smaller one so it ends up at `size`, as an icon should.
  return (
    <View
      style={{
        width: size,
        height: size,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <SymbolView name={symbol} size={size / fontScale} tintColor={color} />
    </View>
  );
}

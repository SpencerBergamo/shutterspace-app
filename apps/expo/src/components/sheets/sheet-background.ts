import { presentationBackground } from "@expo/ui/swift-ui/modifiers";
import type { ModifierConfig } from "@expo/ui/swift-ui/modifiers";
import { Platform } from "react-native";

/**
 * Modifiers for the universal `@expo/ui` `BottomSheet` that paint it with an
 * opaque color instead of iOS 26's translucent Liquid Glass, so every sheet
 * reads the same. Material bottom sheets are already opaque.
 */
export function opaqueSheetModifiers(color: string): ModifierConfig[] {
    return Platform.OS === "ios" ? [presentationBackground(color)] : [];
}

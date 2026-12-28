import type { AppThemeColors } from "@/src/constants/styles";
import { Platform } from "react-native";

/**
 * Android's `FieldGroup` defaults to a Material surface tinted by the seed color, which
 * shows a seam against our header. iOS keeps the system grouped background.
 */
export function fieldGroupStyle(colors: AppThemeColors) {
    return Platform.OS === "android" ? { backgroundColor: colors.background } : undefined;
}

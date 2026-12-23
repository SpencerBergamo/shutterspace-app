import { Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/**
 * Bottom space a `formSheet` route must leave below its content. iOS adds the home
 * indicator's safe area under the sheet itself; Android draws the sheet edge to
 * edge, behind the navigation bar, so the content has to clear the bar.
 */
export function useFormSheetBottomInset(): number {
    const { bottom } = useSafeAreaInsets();
    return Platform.OS === "android" ? bottom : 0;
}

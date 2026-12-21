import { useAppTheme } from "@/src/context/AppThemeContext";
import { Stack } from "expo-router";
import type { HomeSearchProps } from "./home-toolbars.types";

/**
 * The native header search bar. On iOS 26+ the bottom toolbar's `SearchBarSlot`
 * hosts it; on Android it's a search action in the top app bar that expands
 * into a search field.
 */
export function HomeSearchBar({ onChangeText, onStart, onEnd }: HomeSearchProps) {
    const { colors } = useAppTheme();

    return (
        <Stack.SearchBar
            placeholder="Search albums"
            autoCapitalize="none"
            tintColor={colors.primary}
            textColor={colors.text}
            hintTextColor={colors.caption}
            headerIconColor={colors.text}
            onChangeText={(event) => onChangeText(event.nativeEvent.text)}
            onFocus={onStart}
            onOpen={onStart}
            onCancelButtonPress={onEnd}
            onClose={onEnd}
        />
    );
}

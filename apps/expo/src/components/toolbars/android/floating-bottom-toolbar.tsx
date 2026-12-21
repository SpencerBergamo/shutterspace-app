import { Host, HorizontalFloatingToolbar } from "@expo/ui/jetpack-compose";
import { Color } from "expo-router";
import type { ReactNode } from "react";
import { type ColorValue, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { type ToolbarColors, ToolbarColorsProvider } from "./toolbar-items";

/**
 * Android-only bottom toolbar: a Material floating toolbar, same as
 * `Stack.Toolbar placement="bottom"` draws.
 *
 * Why not `Stack.Toolbar`: on Android, expo-router hosts that toolbar in a
 * Compose `Host` sized to the whole screen. React Native's touch hit-testing
 * picks that native view as the target for every touch, so nothing under it
 * (album tiles, grid cells) can be pressed. Here the `Host` is only as big as
 * the toolbar, and the area around it lets touches through.
 *
 * iOS keeps using `Stack.Toolbar placement="bottom"` (a real UIToolbar); see the
 * `.ios.tsx` files in `src/components/toolbars/`.
 */
export function FloatingBottomToolbar({
    children,
    backgroundColor,
    tintColor,
    fabColor,
}: {
    children: ReactNode;
    backgroundColor?: ColorValue;
    tintColor?: ColorValue;
    /** Container color for a `ToolbarFabMenu` among the children. */
    fabColor?: ColorValue;
}) {
    const insets = useSafeAreaInsets();
    const colors: ToolbarColors = {
        tint: tintColor ?? Color.android.dynamic.onSurface,
        background: backgroundColor ?? Color.android.dynamic.surfaceContainer,
    };

    return (
        <View
            pointerEvents="box-none"
            style={{ position: "absolute", left: 0, right: 0, bottom: 0, alignItems: "center", paddingBottom: insets.bottom }}
        >
            <Host matchContents>
                <HorizontalFloatingToolbar colors={{ toolbarContainerColor: colors.background, fabContainerColor: fabColor }}>
                    <ToolbarColorsProvider {...colors}>{children}</ToolbarColorsProvider>
                </HorizontalFloatingToolbar>
            </Host>
        </View>
    );
}

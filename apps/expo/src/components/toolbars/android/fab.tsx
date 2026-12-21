import type { PlatformIconName } from "@/src/components/PlatformIcon/platform-icon.types";
import { toolbarIcon } from "@/src/components/PlatformIcon/toolbar-icon";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { DropdownMenu, FloatingActionButton, Host, Icon } from "@expo/ui/jetpack-compose";
import { useState, type ReactNode } from "react";
import { type ImageSourcePropType, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ToolbarColorsProvider, ToolbarMenuItems } from "./toolbar-items";

/**
 * Android-only floating action buttons: Material 3 FABs (rounded squares) pinned
 * to a bottom corner. Each `Host` is only as big as its button, so the content
 * around it stays tappable. iOS uses `Stack.Toolbar placement="bottom"` instead.
 */

/** The button's size (Material's standard FAB). */
export const FAB_SIZE = 56;
/** Gap between a button and the screen's edges (above the safe area). */
export const FAB_MARGIN = 16;

interface FabBaseProps {
    /** A Material Symbol, through `toolbarIcon`. */
    icon: PlatformIconName;
    /** Read by screen readers; the button shows only the icon. */
    accessibilityLabel: string;
    /** Bottom corner: `start` (left) or `end` (right). Defaults to `end`. */
    side?: "start" | "end";
    /** `primary`: the brand teal, for the screen's main action. `surface`: secondary actions. */
    tone?: "primary" | "surface";
}

export interface FabProps extends FabBaseProps {
    onPress: () => void;
}

function useFabColors(tone: FabBaseProps["tone"]) {
    const { colors } = useAppTheme();
    return tone === "surface"
        ? { container: colors.surface, icon: colors.text }
        : { container: colors.primary, icon: "#FFFFFF" };
}

function FabCorner({ side = "end", children }: { side?: FabBaseProps["side"]; children: ReactNode }) {
    const insets = useSafeAreaInsets();
    return (
        <View
            style={{
                position: "absolute",
                bottom: insets.bottom + FAB_MARGIN,
                ...(side === "start" ? { left: FAB_MARGIN } : { right: FAB_MARGIN }),
            }}
        >
            <Host matchContents>{children}</Host>
        </View>
    );
}

function FabButton({
    icon,
    accessibilityLabel,
    tone,
    onPress,
}: Omit<FabBaseProps, "side"> & { onPress: () => void }) {
    const fabColors = useFabColors(tone);
    return (
        <FloatingActionButton containerColor={fabColors.container} onClick={onPress}>
            <FloatingActionButton.Icon>
                <Icon
                    source={toolbarIcon(icon) as ImageSourcePropType}
                    tint={fabColors.icon}
                    size={24}
                    contentDescription={accessibilityLabel}
                />
            </FloatingActionButton.Icon>
        </FloatingActionButton>
    );
}

export function Fab({ side, onPress, ...button }: FabProps) {
    return (
        <FabCorner side={side}>
            <FabButton {...button} onPress={onPress} />
        </FabCorner>
    );
}

/** A FAB that opens a menu of `ToolbarMenuItem`s, anchored to the button. */
export function FabMenu({ side, children, ...button }: FabBaseProps & { children: ReactNode }) {
    const { colors } = useAppTheme();
    const [expanded, setExpanded] = useState(false);

    return (
        <FabCorner side={side}>
            <ToolbarColorsProvider tint={colors.text} background={colors.surface}>
                <DropdownMenu expanded={expanded} onDismissRequest={() => setExpanded(false)} color={colors.surface}>
                    <DropdownMenu.Trigger>
                        <FabButton {...button} onPress={() => setExpanded(true)} />
                    </DropdownMenu.Trigger>
                    <DropdownMenu.Items>
                        <ToolbarMenuItems onClose={() => setExpanded(false)}>{children}</ToolbarMenuItems>
                    </DropdownMenu.Items>
                </DropdownMenu>
            </ToolbarColorsProvider>
        </FabCorner>
    );
}

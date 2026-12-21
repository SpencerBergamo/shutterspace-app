import type { PlatformIconName } from "@/src/components/PlatformIcon/platform-icon.types";
import { toolbarIcon } from "@/src/components/PlatformIcon/toolbar-icon";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { FloatingActionButton, Host, Icon } from "@expo/ui/jetpack-compose";
import { type ImageSourcePropType, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** The button's diameter (Material's standard FAB). */
export const FAB_SIZE = 56;
/** Gap between the button and the screen's edges (above the safe area). */
export const FAB_MARGIN = 16;

export interface FabProps {
    /** A Material Symbol, through `toolbarIcon`. */
    icon: PlatformIconName;
    /** Read by screen readers; the button shows only the icon. */
    accessibilityLabel: string;
    onPress: () => void;
}

/**
 * Android-only. The screen's main action, floating bottom-end: a Material 3 FloatingActionButton
 * in the brand color. Its `Host` is only as big as the button, so the content
 * around it stays tappable. iOS uses a `Stack.Toolbar placement="bottom"` button instead.
 */
export function Fab({ icon, accessibilityLabel, onPress }: FabProps) {
    const { colors } = useAppTheme();
    const insets = useSafeAreaInsets();

    return (
        <View style={{ position: "absolute", right: FAB_MARGIN, bottom: insets.bottom + FAB_MARGIN }}>
            <Host matchContents>
                <FloatingActionButton containerColor={colors.primary} onClick={onPress}>
                    <FloatingActionButton.Icon>
                        <Icon
                            source={toolbarIcon(icon) as ImageSourcePropType}
                            tint="#FFFFFF"
                            size={24}
                            contentDescription={accessibilityLabel}
                        />
                    </FloatingActionButton.Icon>
                </FloatingActionButton>
            </Host>
        </View>
    );
}

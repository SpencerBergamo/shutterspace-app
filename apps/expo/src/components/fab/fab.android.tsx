import { toolbarIcon } from "@/src/components/PlatformIcon/toolbar-icon";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { FloatingActionButton, Host, Icon } from "@expo/ui/jetpack-compose";
import { type ImageSourcePropType, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FAB_MARGIN, type FabProps } from "./fab.types";

/**
 * The screen's main action, floating bottom-end: a Material 3 FloatingActionButton
 * in the brand color. Its `Host` is only as big as the button, so the content
 * around it stays tappable.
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

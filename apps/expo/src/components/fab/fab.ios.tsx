import { iosIconMap } from "@/src/components/PlatformIcon/platform-icon.types";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { Button, Host, Image } from "@expo/ui/swift-ui";
import { accessibilityLabel, buttonBorderShape, buttonStyle, frame, tint } from "@expo/ui/swift-ui/modifiers";
import { isLiquidGlassAvailable } from "expo-glass-effect";
import * as Haptics from "expo-haptics";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FAB_MARGIN, FAB_SIZE, type FabProps } from "./fab.types";

/** Liquid glass on iOS 26+; the filled prominent style before it. */
const PROMINENT_STYLE = isLiquidGlassAvailable() ? "glassProminent" : "borderedProminent";

/**
 * The screen's main action, floating bottom-trailing: a SwiftUI circle button in
 * prominent liquid glass, tinted with the brand color.
 */
export function Fab({ icon, accessibilityLabel: label, onPress }: FabProps) {
    const { colors } = useAppTheme();
    const insets = useSafeAreaInsets();

    return (
        <View style={{ position: "absolute", right: FAB_MARGIN, bottom: insets.bottom + FAB_MARGIN }}>
            <Host matchContents>
                <Button
                    onPress={() => {
                        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                        onPress();
                    }}
                    modifiers={[
                        buttonStyle(PROMINENT_STYLE),
                        buttonBorderShape("circle"),
                        tint(colors.primary),
                        accessibilityLabel(label),
                    ]}
                >
                    <Image
                        systemName={iosIconMap[icon]}
                        size={22}
                        modifiers={[frame({ width: FAB_SIZE - 16, height: FAB_SIZE - 16 })]}
                    />
                </Button>
            </Host>
        </View>
    );
}

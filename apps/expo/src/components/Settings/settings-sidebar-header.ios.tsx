import { Button, Host } from "@expo/ui/swift-ui";
import { buttonBorderShape, buttonStyle, controlSize, labelStyle } from "@expo/ui/swift-ui/modifiers";
import { Platform, PlatformColor, StyleSheet, Text, View } from "react-native";
import type { SettingsSidebarHeaderProps } from "./settings-sidebar-header.types";

/** Liquid Glass on iOS 26+, like the toolbar's own close button; a bordered circle before. */
const supportsGlass = Platform.OS === "ios" && parseInt(String(Platform.Version), 10) >= 26;

/**
 * The tablet sidebar's title and close button, drawn to match the detail pane's
 * native nav bar beside it (centered inline title, ✕ leading). The sidebar sits
 * beside the detail stack rather than in a screen, so it can't use `Stack.Toolbar`.
 */
export function SettingsSidebarHeader({ onClose, colors }: SettingsSidebarHeaderProps) {
    return (
        <View style={styles.row}>
            <Text
                style={[styles.title, { color: colors.text }]}
                accessibilityRole="header"
                pointerEvents="none"
            >
                Settings
            </Text>
            <Host matchContents>
                <Button
                    label="Close"
                    systemImage="xmark"
                    onPress={onClose}
                    modifiers={[
                        labelStyle("iconOnly"),
                        controlSize("large"),
                        buttonStyle(supportsGlass ? "glass" : "bordered"),
                        buttonBorderShape("circle"),
                    ]}
                />
            </Host>
        </View>
    );
}

const styles = StyleSheet.create({
    row: {
        flexDirection: "row",
        alignItems: "center",
        // Puts the title on the same line as the detail pane's nav bar title.
        paddingTop: 10,
        paddingBottom: 6,
        paddingHorizontal: 16,
        // The Form's own background (lighter inside a sheet), so the header doesn't read as a band.
        backgroundColor: PlatformColor("systemGroupedBackground"),
    },
    title: {
        position: "absolute",
        left: 0,
        right: 0,
        top: 10,
        bottom: 6,
        textAlign: "center",
        textAlignVertical: "center",
        lineHeight: 44,
        fontSize: 17,
        fontWeight: "600",
    },
});

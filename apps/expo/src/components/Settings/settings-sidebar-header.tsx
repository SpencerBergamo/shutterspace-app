import { toolbarIcon } from "@/src/components/PlatformIcon/toolbar-icon";
import { Host, Icon, IconButton } from "@expo/ui/jetpack-compose";
import type { ImageSourcePropType } from "react-native";
import { StyleSheet, Text, View } from "react-native";
import type { SettingsSidebarHeaderProps } from "./settings-sidebar-header.types";

/**
 * The tablet sidebar's title and close button. The sidebar sits beside the
 * detail stack rather than in a screen, so it can't use `Stack.Toolbar`.
 */
export function SettingsSidebarHeader({ onClose, colors }: SettingsSidebarHeaderProps) {
    return (
        <View style={styles.row}>
            <Host matchContents>
                <IconButton onClick={onClose}>
                    <Icon
                        source={toolbarIcon("close") as ImageSourcePropType}
                        tint={colors.text}
                        size={24}
                        contentDescription="Close"
                    />
                </IconButton>
            </Host>
            <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
                Settings
            </Text>
        </View>
    );
}

const styles = StyleSheet.create({
    row: {
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        paddingHorizontal: 8,
        paddingTop: 8,
        paddingBottom: 4,
    },
    title: {
        fontSize: 22,
        fontWeight: "500",
    },
});

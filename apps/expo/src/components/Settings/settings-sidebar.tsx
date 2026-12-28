import { SettingsProfileRow, SettingsRow } from "@/src/components/Settings/settings-rows";
import { useSessionSection } from "@/src/components/Settings/settings-sections";
import { SettingsSidebarHeader } from "@/src/components/Settings/settings-sidebar-header";
import { fieldGroupStyle } from "@/src/components/Settings/field-group-style";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { FieldGroup, Host } from "@expo/ui";
import { api } from "@shutterspace/backend/convex/_generated/api";
import { useQuery } from "convex/react";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { Platform, PlatformColor, StyleSheet, View } from "react-native";

/** What the tablet detail pane can show, one per sidebar row. */
export type SettingsPane = "profile" | "account" | "preferences" | "support" | "delete-account";

/** Which sidebar row a settings path belongs to; pushed screens highlight their parent. */
export function settingsPaneForPath(pathname: string): SettingsPane {
    const leaf = pathname.split("/").filter(Boolean).at(-1);
    switch (leaf) {
        case "edit-profile":
            return "profile";
        case "preferences":
            return "preferences";
        case "support":
        case "contact-us":
            return "support";
        case "delete-account":
            return "delete-account";
        default:
            return "account";
    }
}

export const SETTINGS_SIDEBAR_WIDTH = 320;

/**
 * The tablet Settings sidebar, like the system Settings app's: the profile,
 * the section list, and Sign Out / Delete Account. Picking a row shows it in
 * the detail pane beside it (see settings/_layout).
 */
export function SettingsSidebar({ active, onSelect }: { active: SettingsPane; onSelect: (pane: SettingsPane) => void }) {
    const { colors, colorScheme } = useAppTheme();
    const profile = useQuery(api.profile.getUserProfile);

    const select = (pane: SettingsPane) => {
        if (pane === active) return;
        void Haptics.selectionAsync();
        onSelect(pane);
    };

    const session = useSessionSection({
        onDeleteAccount: () => select("delete-account"),
        deleteAccountSelected: active === "delete-account",
    });

    return (
        <View style={[styles.sidebar, { borderRightColor: Platform.OS === "ios" ? PlatformColor("separator") : colors.border }]}>
            <SettingsSidebarHeader colors={colors} onClose={() => router.dismiss()} />
            <Host style={styles.host} colorScheme={colorScheme} seedColor={colors.primary}>
                <FieldGroup style={fieldGroupStyle(colors)}>
                    <FieldGroup.Section>
                        <SettingsProfileRow
                            nickname={profile?.nickname}
                            email={profile?.email}
                            avatarKey={profile?.avatarKey}
                            selected={active === "profile"}
                            onPress={() => select("profile")}
                            colors={colors}
                        />
                    </FieldGroup.Section>
                    <FieldGroup.Section>
                        <SettingsRow
                            colors={colors}
                            title="Account"
                            icon="person"
                            selected={active === "account"}
                            onPress={() => select("account")}
                        />
                        <SettingsRow
                            colors={colors}
                            title="Preferences"
                            icon="settings"
                            selected={active === "preferences"}
                            onPress={() => select("preferences")}
                        />
                        <SettingsRow
                            colors={colors}
                            title="Support"
                            icon="help"
                            selected={active === "support"}
                            onPress={() => select("support")}
                        />
                    </FieldGroup.Section>
                    {session}
                </FieldGroup>
            </Host>
        </View>
    );
}

const styles = StyleSheet.create({
    sidebar: {
        width: SETTINGS_SIDEBAR_WIDTH,
        borderRightWidth: StyleSheet.hairlineWidth,
        // Under the header's padding, match the Form rather than the app background.
        ...(Platform.OS === "ios" ? { backgroundColor: PlatformColor("systemGroupedBackground") } : null),
    },
    host: {
        flex: 1,
    },
});

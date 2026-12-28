import {
    isSettingsSection,
    useLegalSection,
    usePreferencesSection,
    useSupportSection,
} from "@/src/components/Settings/settings-sections";
import { fieldGroupStyle } from "@/src/components/Settings/field-group-style";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { FieldGroup, Host } from "@expo/ui";
import { Redirect, useLocalSearchParams } from "expo-router";
import type { ReactNode } from "react";
import { StyleSheet } from "react-native";

/** A tablet settings pane picked from the sidebar. Account is the index route. */
export default function SettingsSectionScreen() {
    const { section } = useLocalSearchParams<{ section: string }>();

    if (!isSettingsSection(section)) return <Redirect href="/(home)/settings" />;

    return section === "preferences" ? <PreferencesPane /> : <SupportPane />;
}

function PreferencesPane() {
    return <Pane>{usePreferencesSection()}</Pane>;
}

/** Support carries Legal too, so neither pane is just two rows. */
function SupportPane() {
    const support = useSupportSection();
    const legal = useLegalSection();

    return (
        <Pane>
            {support}
            {legal}
        </Pane>
    );
}

function Pane({ children }: { children: ReactNode }) {
    const { colors, colorScheme } = useAppTheme();

    return (
        <Host style={styles.host} colorScheme={colorScheme} seedColor={colors.primary}>
            <FieldGroup style={fieldGroupStyle(colors)}>{children}</FieldGroup>
        </Host>
    );
}

const styles = StyleSheet.create({
    host: {
        flex: 1,
    },
});

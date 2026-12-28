import { FriendCodeSheet } from "@/src/components/friends/friend-code-sheet";
import { ModalToolbar } from "@/src/components/toolbars";
import { SettingsProfileRow } from "@/src/components/Settings/settings-rows";
import {
    useAccountSection,
    useLegalSection,
    usePreferencesSection,
    useSessionSection,
    useSupportSection,
} from "@/src/components/Settings/settings-sections";
import { fieldGroupStyle } from "@/src/components/Settings/field-group-style";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { useIsTablet } from "@/src/hooks/use-is-tablet";
import { FieldGroup, Host } from "@expo/ui";
import { api } from "@shutterspace/backend/convex/_generated/api";
import { useQuery } from "convex/react";
import { router } from "expo-router";
import { useState } from "react";
import { Platform, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/**
 * Settings, as a native grouped list: SwiftUI `Form` on iOS, Material 3 grouped
 * `ListItem`s on Android (via the universal `FieldGroup`).
 *
 * On tablets this is the Account pane beside the sidebar (see `_layout`), which
 * holds the profile row, the other sections and the close button.
 */
export default function SettingsScreen() {
    const { isTablet } = useIsTablet();
    const [sharingCode, setSharingCode] = useState(false);
    const onShareCode = () => setSharingCode(true);

    return (
        <>
            {isTablet ? <TabletAccountPane onShareCode={onShareCode} /> : <PhoneSettings onShareCode={onShareCode} />}
            <FriendCodeSheet open={sharingCode} onClose={() => setSharingCode(false)} />
        </>
    );
}

function TabletAccountPane({ onShareCode }: { onShareCode: () => void }) {
    const { colors, colorScheme } = useAppTheme();
    const account = useAccountSection({ onShareCode });

    return (
        <Host style={styles.host} colorScheme={colorScheme} seedColor={colors.primary}>
            <FieldGroup style={fieldGroupStyle(colors)}>{account}</FieldGroup>
        </Host>
    );
}

function PhoneSettings({ onShareCode }: { onShareCode: () => void }) {
    const { colors, colorScheme } = useAppTheme();
    const profile = useQuery(api.profile.getUserProfile);
    const account = useAccountSection({ onShareCode });
    const preferences = usePreferencesSection();
    const support = useSupportSection();
    const legal = useLegalSection();
    const session = useSessionSection();
    const { bottom } = useSafeAreaInsets();

    return (
        <>
            <ModalToolbar dismiss={{ kind: "close", onPress: () => router.dismiss() }} />

            <Host style={styles.host} colorScheme={colorScheme} seedColor={colors.primary}>
                <FieldGroup style={fieldGroupStyle(colors)}>
                    <FieldGroup.Section>
                        <SettingsProfileRow
                            nickname={profile?.nickname}
                            email={profile?.email}
                            avatarKey={profile?.avatarKey}
                            onPress={() => router.push("/(home)/settings/edit-profile")}
                            colors={colors}
                        />
                    </FieldGroup.Section>
                    {account}
                    {preferences}
                    {support}
                    {legal}
                    {session}
                    {/* Android's list ends 16dp from the screen edge, under the navigation bar; an empty
                        section lets the last row scroll clear of it. */}
                    {Platform.OS === "android" ? (
                        <FieldGroup.Section style={{ height: bottom + 16 }}>{null}</FieldGroup.Section>
                    ) : null}
                </FieldGroup>
            </Host>
        </>
    );
}

const styles = StyleSheet.create({
    host: {
        flex: 1,
    },
});

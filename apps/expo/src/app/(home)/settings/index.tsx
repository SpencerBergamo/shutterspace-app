import { toolbarIcon } from "@/src/components/PlatformIcon/toolbar-icon";
import { FriendCodeSheet } from "@/src/components/friends/friend-code-sheet";
import { SettingsPickerRow, SettingsProfileRow, SettingsRow } from "@/src/components/Settings/settings-rows";
import { useAppTheme, type ThemePreference } from "@/src/context/AppThemeContext";
import { clearLocalCache, formatCacheSize, getLocalCacheSize } from "@/src/lib/clearLocalCache";
import { FieldGroup, Host, Text } from "@expo/ui";
import { getAuth } from "@react-native-firebase/auth";
import { api } from "@shutterspace/backend/convex/_generated/api";
import { useQuery } from "convex/react";
import Constants from "expo-constants";
import * as Haptics from "expo-haptics";
import { router, Stack } from "expo-router";
import * as StoreReview from "expo-store-review";
import { useCallback, useEffect, useState } from "react";
import { Alert, InteractionManager, Linking, StyleSheet } from "react-native";

const APPEARANCE_OPTIONS: { label: string; value: ThemePreference }[] = [
    { label: "System", value: "system" },
    { label: "Light", value: "light" },
    { label: "Dark", value: "dark" },
];

/**
 * Settings, as a native grouped list: SwiftUI `Form` on iOS, Material 3 grouped
 * `ListItem`s on Android (via the universal `FieldGroup`).
 */
export default function SettingsScreen() {
    const auth = getAuth();
    const { colors, colorScheme, themePreference, setThemePreference } = useAppTheme();
    const profile = useQuery(api.profile.getUserProfile);
    const [cacheSize, setCacheSize] = useState<number | null>(null);
    const [sharingCode, setSharingCode] = useState(false);

    const refreshCacheSize = useCallback(() => {
        try {
            setCacheSize(getLocalCacheSize());
        } catch (error) {
            console.warn("Couldn't measure cache:", error);
        }
    }, []);

    // Measuring walks the image cache folder synchronously; wait out the open animation.
    useEffect(() => {
        const task = InteractionManager.runAfterInteractions(refreshCacheSize);
        return () => task.cancel();
    }, [refreshCacheSize]);

    const handleOpenUrl = async (url: string) => {
        const supported = await Linking.canOpenURL(url);

        if (supported) {
            await Linking.openURL(url);
            return;
        }

        Alert.alert(`Don't know how to open this URL: ${url}`);
    };

    const handleLogout = () => {
        Alert.alert("Sign Out", "Are you sure you want to sign out?", [
            { text: "Cancel", style: "cancel" },
            {
                text: "Sign Out",
                style: "destructive",
                onPress: () => {
                    auth.signOut();
                },
            },
        ]);
    };

    const handleClearCache = () => {
        Alert.alert(
            "Clear Cache",
            "This removes downloaded photos, videos and album data stored on this device. Everything in your account stays available, and you'll stay signed in.",
            [
                { text: "Cancel", style: "cancel" },
                {
                    text: "Clear",
                    style: "destructive",
                    onPress: async () => {
                        try {
                            await clearLocalCache();
                            Alert.alert("Cache Cleared", "Media will download again as you browse.");
                        } catch (error) {
                            console.error("Failed to clear cache:", error);
                            Alert.alert("Couldn't Clear Cache", "Please try again.");
                        } finally {
                            refreshCacheSize();
                        }
                    },
                },
            ],
        );
    };

    const handleReviewApp = async () => {
        await StoreReview.requestReview();
    };

    // Friends lives on the home stack: close Settings first so Back returns home.
    const openFriends = () => {
        void Haptics.selectionAsync();
        router.dismiss();
        router.push("/(home)/friends");
    };

    return (
        <>
            <Stack.Toolbar placement="left">
                <Stack.Toolbar.Button icon={toolbarIcon("close")} accessibilityLabel="Close" onPress={() => router.dismiss()} />
            </Stack.Toolbar>

            <Host style={styles.host} colorScheme={colorScheme} seedColor={colors.primary}>
                <FieldGroup>
                    <FieldGroup.Section>
                        <SettingsProfileRow
                            nickname={profile?.nickname}
                            email={profile?.email}
                            avatarKey={profile?.avatarKey}
                            onPress={() => router.push("/(home)/settings/edit-profile")}
                            colors={colors}
                        />
                    </FieldGroup.Section>

                    <FieldGroup.Section title="Account">
                        <SettingsRow colors={colors} title="Friends" icon="friends" onPress={openFriends} />
                        <SettingsRow
                            colors={colors}
                            title="Share My Code"
                            icon="qrcode"
                            onPress={() => {
                                void Haptics.selectionAsync();
                                setSharingCode(true);
                            }}
                        />
                        <SettingsRow colors={colors} title="Shutterspace Plan" icon="plan" comingSoon />
                    </FieldGroup.Section>

                    <FieldGroup.Section title="Preferences">
                        <SettingsRow colors={colors} title="Notifications" icon="notifications" comingSoon />
                        <SettingsPickerRow
                            colors={colors}
                            title="Appearance"
                            icon="appearance"
                            value={themePreference}
                            options={APPEARANCE_OPTIONS}
                            onChange={setThemePreference}
                        />
                        <SettingsRow
                            colors={colors}
                            title="App Permissions"
                            icon="permissions"
                            onPress={() => Linking.openSettings()}
                        />
                        <SettingsRow
                            colors={colors}
                            title="Clear Cache"
                            icon="storage"
                            value={cacheSize != null ? formatCacheSize(cacheSize) : undefined}
                            onPress={handleClearCache}
                        />
                    </FieldGroup.Section>

                    <FieldGroup.Section title="Support">
                        <SettingsRow colors={colors} title="Rate Shutterspace" icon="star" onPress={handleReviewApp} />
                        <SettingsRow
                            colors={colors}
                            title="Report a Problem"
                            icon="help"
                            onPress={() => router.push("/(home)/settings/contact-us")}
                        />
                    </FieldGroup.Section>

                    <FieldGroup.Section title="Legal">
                        <SettingsRow
                            colors={colors}
                            title="Terms of Service"
                            icon="document"
                            onPress={() => handleOpenUrl("https://shutterspace.app/terms")}
                        />
                        <SettingsRow
                            colors={colors}
                            title="Privacy Policy"
                            icon="shield"
                            onPress={() => handleOpenUrl("https://shutterspace.app/privacy")}
                        />
                    </FieldGroup.Section>

                    <FieldGroup.Section>
                        <SettingsRow colors={colors} title="Sign Out" icon="logout" onPress={handleLogout} destructive />
                        <SettingsRow
                            colors={colors}
                            title="Delete Account"
                            icon="delete"
                            destructive
                            onPress={() => router.push("/(home)/settings/delete-account")}
                        />
                        <FieldGroup.SectionFooter>
                            <Text textStyle={{ fontSize: 12, color: colors.caption }}>
                                {`Shutterspace ${Constants.expoConfig?.version ?? "—"}`}
                            </Text>
                        </FieldGroup.SectionFooter>
                    </FieldGroup.Section>
                </FieldGroup>
            </Host>

            <FriendCodeSheet open={sharingCode} onClose={() => setSharingCode(false)} />
        </>
    );
}

const styles = StyleSheet.create({
    host: {
        flex: 1,
    },
});

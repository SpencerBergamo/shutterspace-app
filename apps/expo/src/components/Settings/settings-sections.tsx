import { SettingsPickerRow, SettingsRow } from "@/src/components/Settings/settings-rows";
import { useAppTheme, type ThemePreference } from "@/src/context/AppThemeContext";
import { clearLocalCache, formatCacheSize, getLocalCacheSize } from "@/src/lib/clearLocalCache";
import { FieldGroup, Text } from "@expo/ui";
import { getAuth } from "@react-native-firebase/auth";
import Constants from "expo-constants";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import * as StoreReview from "expo-store-review";
import { useCallback, useEffect, useState } from "react";
import { Alert, Linking } from "react-native";

/**
 * The groups of the Settings screen. A phone stacks every group in one list;
 * a tablet shows them a pane at a time beside the sidebar (see settings/_layout).
 *
 * Each is a hook that returns a `FieldGroup.Section` element, placed directly in
 * a `FieldGroup`. They aren't components: Android's `FieldGroup` only recognizes
 * direct `FieldGroup.Section` children and wraps anything else as a row.
 */

/** Tablet panes besides Account (the index route), by route param → header title. */
export const SETTINGS_SECTIONS = {
    preferences: "Preferences",
    support: "Support",
} as const;

export type SettingsSectionName = keyof typeof SETTINGS_SECTIONS;

export function isSettingsSection(value: unknown): value is SettingsSectionName {
    return typeof value === "string" && Object.hasOwn(SETTINGS_SECTIONS, value);
}

const APPEARANCE_OPTIONS: { label: string; value: ThemePreference }[] = [
    { label: "System", value: "system" },
    { label: "Light", value: "light" },
    { label: "Dark", value: "dark" },
];

async function openUrl(url: string) {
    const supported = await Linking.canOpenURL(url);

    if (supported) {
        await Linking.openURL(url);
        return;
    }

    Alert.alert(`Don't know how to open this URL: ${url}`);
}

/**
 * `onShareCode` opens the screen's `FriendCodeSheet`, which renders outside the
 * native `Host` (it's a React Native sheet, not a Form row).
 */
export function useAccountSection({ onShareCode }: { onShareCode: () => void }) {
    const { colors } = useAppTheme();

    // Friends lives on the home stack: close Settings first so Back returns home.
    const openFriends = () => {
        void Haptics.selectionAsync();
        router.dismiss();
        router.push("/(home)/friends");
    };

    return (
        <FieldGroup.Section title="Account">
            <SettingsRow colors={colors} title="Friends" icon="friends" onPress={openFriends} />
            <SettingsRow
                colors={colors}
                title="Share My Code"
                icon="qrcode"
                onPress={() => {
                    void Haptics.selectionAsync();
                    onShareCode();
                }}
            />
            <SettingsRow colors={colors} title="Shutterspace Plan" icon="plan" comingSoon />
        </FieldGroup.Section>
    );
}

export function usePreferencesSection() {
    const { colors, themePreference, setThemePreference } = useAppTheme();
    const [cacheSize, setCacheSize] = useState<number | null>(null);

    const refreshCacheSize = useCallback(() => {
        try {
            setCacheSize(getLocalCacheSize());
        } catch (error) {
            console.warn("Couldn't measure cache:", error);
        }
    }, []);

    // Measuring walks the image cache folder synchronously; wait for an idle frame
    // so it doesn't stall the open animation.
    useEffect(() => {
        const handle = requestIdleCallback(refreshCacheSize);
        return () => cancelIdleCallback(handle);
    }, [refreshCacheSize]);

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

    return (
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
    );
}

export function useSupportSection() {
    const { colors } = useAppTheme();

    return (
        <FieldGroup.Section title="Support">
            <SettingsRow
                colors={colors}
                title="Rate Shutterspace"
                icon="star"
                onPress={() => void StoreReview.requestReview()}
            />
            <SettingsRow
                colors={colors}
                title="Report a Problem"
                icon="help"
                onPress={() => router.push("/(home)/settings/contact-us")}
            />
        </FieldGroup.Section>
    );
}

export function useLegalSection() {
    const { colors } = useAppTheme();

    return (
        <FieldGroup.Section title="Legal">
            <SettingsRow
                colors={colors}
                title="Terms of Service"
                icon="document"
                onPress={() => openUrl("https://shutterspace.app/terms")}
            />
            <SettingsRow
                colors={colors}
                title="Privacy Policy"
                icon="shield"
                onPress={() => openUrl("https://shutterspace.app/privacy")}
            />
        </FieldGroup.Section>
    );
}

/** Sign Out, Delete Account and the version footer. */
export function useSessionSection({
    onDeleteAccount = () => router.push("/(home)/settings/delete-account"),
    deleteAccountSelected,
}: {
    onDeleteAccount?: () => void;
    deleteAccountSelected?: boolean;
} = {}) {
    const { colors } = useAppTheme();

    const handleLogout = () => {
        Alert.alert("Sign Out", "Are you sure you want to sign out?", [
            { text: "Cancel", style: "cancel" },
            {
                text: "Sign Out",
                style: "destructive",
                onPress: () => {
                    void getAuth().signOut();
                },
            },
        ]);
    };

    return (
        <FieldGroup.Section>
            <SettingsRow colors={colors} title="Sign Out" icon="logout" onPress={handleLogout} destructive />
            <SettingsRow
                colors={colors}
                title="Delete Account"
                icon="delete"
                destructive
                selected={deleteAccountSelected}
                onPress={onDeleteAccount}
            />
            <FieldGroup.SectionFooter>
                <Text textStyle={{ fontSize: 12, color: colors.caption }}>
                    {`Shutterspace ${Constants.expoConfig?.version ?? "—"}`}
                </Text>
            </FieldGroup.SectionFooter>
        </FieldGroup.Section>
    );
}

import { toolbarIcon } from "@/src/components/PlatformIcon/toolbar-icon";
import { SettingsProfileRow, SettingsRow } from "@/src/components/Settings/settings-rows";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { FieldGroup, Host, Text } from "@expo/ui";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getAuth } from "@react-native-firebase/auth";
import { api } from "@shutterspace/backend/convex/_generated/api";
import { useQuery } from "convex/react";
import Constants from "expo-constants";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { router, Stack } from "expo-router";
import * as StoreReview from "expo-store-review";
import { Alert, Linking, Share, StyleSheet } from "react-native";

/**
 * Settings, as a native grouped list: SwiftUI `Form` on iOS, Material 3 grouped
 * `ListItem`s on Android (via the universal `FieldGroup`).
 */
export default function SettingsScreen() {
    const auth = getAuth();
    const { colors, colorScheme } = useAppTheme();
    const profile = useQuery(api.profile.getUserProfile);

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
            "This removes cached photos and data from this device. Everything in your account stays available.",
            [
                { text: "Cancel", style: "cancel" },
                {
                    text: "Clear",
                    style: "destructive",
                    onPress: async () => {
                        await Promise.all([
                            AsyncStorage.clear(),
                            Image.clearDiskCache(),
                            Image.clearMemoryCache(),
                        ]);
                        Alert.alert("Cache Cleared", "The cache has been cleared successfully.");
                    },
                },
            ],
        );
    };

    const handleReviewApp = async () => {
        await StoreReview.requestReview();
    };

    const handleShareProfile = async () => {
        try {
            await Haptics.selectionAsync();
            await Share.share({
                title: "Join me on Shutterspace!",
                message: `Check out my profile: https://shutterspace.app/shareId/${profile?.shareCode}`,
                url: `https://shutterspace.app/shareId/${profile?.shareCode}`,
            });
        } catch (error) {
            console.error("Failed to share profile:", error);
        }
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
                        <SettingsRow colors={colors} title="Share Profile" icon="share" onPress={handleShareProfile} />
                        <SettingsRow colors={colors} title="Shutterspace Plan" icon="plan" comingSoon />
                    </FieldGroup.Section>

                    <FieldGroup.Section title="Preferences">
                        <SettingsRow colors={colors} title="Notifications" icon="notifications" comingSoon />
                        <SettingsRow colors={colors} title="Appearance" icon="appearance" comingSoon />
                        <SettingsRow
                            colors={colors}
                            title="App Permissions"
                            icon="permissions"
                            onPress={() => Linking.openSettings()}
                        />
                        <SettingsRow colors={colors} title="Clear Cache" icon="storage" onPress={handleClearCache} />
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
                        <SettingsRow colors={colors} title="Delete Account" icon="delete" destructive comingSoon />
                        <FieldGroup.SectionFooter>
                            <Text textStyle={{ fontSize: 12, color: colors.caption }}>
                                {`Shutterspace ${Constants.expoConfig?.version ?? "—"}`}
                            </Text>
                        </FieldGroup.SectionFooter>
                    </FieldGroup.Section>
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

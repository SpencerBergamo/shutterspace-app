import { AlbumMediaRegistryProvider } from "@/src/context/AlbumMediaRegistryContext";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { api } from "@shutterspace/backend/convex/_generated/api";
import { isAccountDeletionRequestInProgress } from "@/src/lib/accountDeletion";
import { useWordmarkFontSize } from "@/src/components/toolbars";
import { getAlbumSnapshot } from "@/src/lib/albumSnapshotCache";
import { getAuth } from "@react-native-firebase/auth";
import { useMutation, useQuery } from "convex/react";
import { Redirect } from "expo-router";
import { Stack } from "expo-router/stack";
import { useEffect, useRef } from "react";
import { ActivityIndicator, Alert, Platform, View } from "react-native";

// Sheets whose header carries a ModalToolbar. Android form sheets get no native header (so no
// title, Close or Save), so there they open as a full-screen modal, Material's full-screen dialog.
const HEADED_SHEET = Platform.OS === "android" ? "modal" : "formSheet";

// Deep links (e.g. /invite/{code}) open with the albums list underneath, so Back lands home.
export const unstable_settings = {
    initialRouteName: "index",
};

export default function HomeLayout() {
    const { colors } = useAppTheme();
    const wordmarkSize = useWordmarkFontSize();
    const profile = useQuery(api.profile.getUserProfile);
    useCancelPendingAccountDeletion(profile?.deletionScheduledAt);

    if (profile === undefined) {
        return (
            <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
                <ActivityIndicator size="large" color={colors.text} />
            </View>
        );
    }

    if (profile === null) return <Redirect href="/welcome" />;

    // Above the album route: recently left albums keep their media subscriptions warm.
    return (
        <AlbumMediaRegistryProvider>
            <Stack screenOptions={{
                headerShown: true,
                // iOS insets content under its glass header; Android has no such inset, so an opaque bar
                // keeps screens from drawing underneath it.
                headerTransparent: Platform.OS === "ios",
                headerStyle: Platform.OS === "ios" ? undefined : { backgroundColor: colors.background },
                headerShadowVisible: false,
                headerLargeTitleEnabled: true,
                headerBackButtonDisplayMode: "minimal",
            }}>
                {/* Wordmark in the site's display font; search and toolbars come from the screen. */}
                <Stack.Screen name="index" >
                    <Stack.Title
                        style={{
                            fontFamily: "SansitaOne",
                            fontWeight: "normal",
                            color: colors.text,
                            ...(wordmarkSize ? { fontSize: wordmarkSize } : null),
                        }}
                        largeStyle={{ fontFamily: "SansitaOne", fontWeight: "normal", color: colors.text }}
                    >
                        {wordmarkSize === null ? "" : "shutterspace"}
                    </Stack.Title>
                </Stack.Screen>
                <Stack.Screen name="inbox" options={{ title: "Inbox" }} />
                <Stack.Screen name="friends" options={{ title: "Friends" }} />
                {/* Incoming friend links: a scanned QR code or a shared shareId link. */}
                <Stack.Screen
                    name="shareId/[code]"
                    options={{
                        headerShown: false,
                        presentation: "formSheet",
                        sheetAllowedDetents: "fitToContents",
                        sheetGrabberVisible: true,
                        contentStyle: { backgroundColor: colors.background },
                    }}
                />
                <Stack.Screen
                    name="add"
                    options={{
                        headerShown: false,
                        presentation: "formSheet",
                        sheetAllowedDetents: "fitToContents",
                        sheetGrabberVisible: true,
                        contentStyle: { backgroundColor: colors.background },
                    }}
                />
                <Stack.Screen
                    name="invite/[code]"
                    options={{
                        headerShown: false,
                        presentation: "fullScreenModal",
                        animation: "slide_from_bottom",
                    }}
                />
                <Stack.Screen
                    name="camera"
                    options={{
                        headerTitle: "",
                        headerTransparent: true,
                        headerStyle: { backgroundColor: "transparent" },
                        headerShadowVisible: false,
                        headerLargeTitleEnabled: false,
                        contentStyle: { flex: 1, backgroundColor: "#000" },
                        animation: "fade",
                        gestureEnabled: false,
                    }}
                />
                <Stack.Screen
                    name="settings"
                    options={{
                        presentation: "modal",
                        headerShown: false,
                    }}
                />
                {/* Album screens live in this Stack (no nested navigator), so they get the native back button and the tile's zoom transition. */}
                <Stack.Screen
                    name="album/[id]/index"
                    options={({ route }) => ({
                        // Title from the home list's snapshot, so the header is right on the first frame of the zoom.
                        title: albumTitleFor(route.params),
                        headerLargeTitleEnabled: false,
                        freezeOnBlur: true,
                    })}
                />
                <Stack.Screen
                    name="album/[id]/media/[mediaId]"
                    options={{
                        title: "",
                        headerLargeTitleEnabled: false,
                        headerBlurEffect: "none",
                        freezeOnBlur: true,
                    }}
                />
                {/* From the media viewer's ••• menu. */}
                <Stack.Screen
                    name="album/[id]/move/[mediaId]"
                    options={{
                        headerTitle: "Move to Album",
                        presentation: HEADED_SHEET,
                        headerTransparent: false,
                        headerLargeTitleEnabled: false,
                        headerStyle: { backgroundColor: colors.background },
                        headerTintColor: colors.text,
                        contentStyle: { backgroundColor: colors.background },
                    }}
                />
                {/* From the album's info sheet → Manage Members. */}
                <Stack.Screen
                    name="album/[id]/members"
                    options={{
                        headerTitle: "Members",
                        presentation: HEADED_SHEET,
                        headerTransparent: false,
                        headerLargeTitleEnabled: false,
                        headerStyle: { backgroundColor: colors.background },
                        headerTintColor: colors.text,
                        contentStyle: { backgroundColor: colors.background },
                    }}
                />
                <Stack.Screen
                    name="album/[id]/settings"
                    options={{
                        headerTitle: "Edit Album",
                        presentation: HEADED_SHEET,
                        headerTransparent: false,
                        headerLargeTitleEnabled: false,
                        // Match the sheet body rather than the transparent default.
                        headerStyle: { backgroundColor: colors.background },
                        headerTintColor: colors.text,
                        contentStyle: { backgroundColor: colors.background },
                    }}
                />

                <Stack.Screen name="new-album" options={{
                    headerTitle: "New Album",
                    headerLargeTitleEnabled: false,
                    presentation: "modal",
                }} />
            </Stack>
        </AlbumMediaRegistryProvider>
    );
}

function albumTitleFor(params: object | undefined): string {
    const id = (params as { id?: unknown } | undefined)?.id;
    return (typeof id === "string" && getAlbumSnapshot(id)?.title) || "";
}

/**
 * ADR-0006: signing back in during the 30-day grace period cancels account
 * deletion and restores the albums it deleted. A session that was already open
 * when deletion was requested (another device) is signed out instead. Skipped
 * while this device is the one requesting deletion (it signs out right after).
 */
function useCancelPendingAccountDeletion(deletionScheduledAt: number | undefined) {
    const cancelAccountDeletion = useMutation(api.account.cancelAccountDeletion);
    const cancelling = useRef(false);

    useEffect(() => {
        if (deletionScheduledAt === undefined || cancelling.current) return;
        if (isAccountDeletionRequestInProgress()) return;

        cancelling.current = true;
        cancelAccountDeletion()
            .then((result) => {
                if (result === "cancelled") {
                    Alert.alert(
                        "Welcome Back",
                        "Your account is no longer scheduled for deletion, and your albums have been restored.",
                    );
                } else if (result === "sign-in-required") {
                    void getAuth().signOut();
                    Alert.alert(
                        "Account Scheduled for Deletion",
                        "This account is being deleted. Sign in again within 30 days to keep it.",
                    );
                }
            })
            .catch((error: unknown) => console.error("Couldn't cancel account deletion:", error))
            .finally(() => {
                cancelling.current = false;
            });
    }, [deletionScheduledAt, cancelAccountDeletion]);
}

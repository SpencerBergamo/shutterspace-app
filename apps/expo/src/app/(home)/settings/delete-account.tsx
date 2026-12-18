import PlatformIcon from "@/src/components/PlatformIcon/platform-icon";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { markAccountDeletionRequested } from "@/src/lib/accountDeletion";
import { getAuth } from "@react-native-firebase/auth";
import { api } from "@shutterspace/backend/convex/_generated/api";
import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import * as AppleAuthentication from "expo-apple-authentication";
import * as Haptics from "expo-haptics";
import { useState } from "react";
import { ActivityIndicator, Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

function errorMessage(error: unknown) {
    return error instanceof ConvexError ? String(error.data) : "Please try again.";
}

function plural(count: number, noun: string) {
    return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

/**
 * Apple requires apps to revoke a Sign in with Apple user's tokens when they
 * delete their account (App Store Review Guideline 5.1.1(v)). Revoking needs a
 * fresh authorization code, so the user confirms with Apple once more.
 * Returns false if they cancelled the Apple sheet.
 */
async function revokeAppleSignIn(): Promise<boolean> {
    if (Platform.OS !== "ios" || !(await AppleAuthentication.isAvailableAsync())) return true;
    try {
        const { authorizationCode } = await AppleAuthentication.signInAsync({ requestedScopes: [] });
        if (!authorizationCode) throw new Error("Apple didn't return an authorization code");
        await getAuth().revokeToken(authorizationCode);
        return true;
    } catch (error) {
        if ((error as { code?: string }).code === "ERR_REQUEST_CANCELED") return false;
        throw error;
    }
}

/** Settings → Delete Account: what will happen, then a confirmed request (ADR-0006). */
export default function DeleteAccountScreen() {
    const { colors } = useAppTheme();
    const profile = useQuery(api.profile.getUserProfile);
    const preview = useQuery(api.account.previewAccountDeletion);
    const requestAccountDeletion = useMutation(api.account.requestAccountDeletion);
    const [deleting, setDeleting] = useState(false);

    const deleteAccount = async () => {
        if (!profile) return;
        setDeleting(true);
        markAccountDeletionRequested(true);
        try {
            if (profile.authProvider === "apple" && !(await revokeAppleSignIn())) {
                markAccountDeletionRequested(false);
                setDeleting(false);
                return;
            }

            await requestAccountDeletion();
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            Alert.alert(
                "Account Scheduled for Deletion",
                "You'll be signed out now. Sign back in within 30 days if you change your mind.",
                [
                    {
                        text: "OK",
                        onPress: () => {
                            getAuth()
                                .signOut()
                                .finally(() => markAccountDeletionRequested(false));
                        },
                    },
                ],
                { cancelable: false },
            );
        } catch (error) {
            console.error("Account deletion failed:", error);
            markAccountDeletionRequested(false);
            setDeleting(false);
            Alert.alert("Couldn't Delete Account", errorMessage(error));
        }
    };

    const confirm = () => {
        Alert.alert(
            "Delete Your Account?",
            "Your account will be deleted in 30 days, along with everything you've added to Shutterspace.",
            [
                { text: "Cancel", style: "cancel" },
                { text: "Delete Account", style: "destructive", onPress: () => void deleteAccount() },
            ],
        );
    };

    if (preview === undefined || profile === undefined) {
        return (
            <View style={[styles.center, { backgroundColor: colors.background }]}>
                <ActivityIndicator color={colors.caption} />
            </View>
        );
    }

    const hosted = preview.hostedAlbums;
    const bullets = [
        hosted.length > 0
            ? `The ${plural(hosted.length, "album")} you host will be deleted. Members are notified and get ${preview.graceDays} days to save their photos.`
            : null,
        preview.otherAlbumsWithUploads > 0
            ? `Your photos and videos in ${plural(preview.otherAlbumsWithUploads, "other album")} will be deleted.`
            : null,
        "Your comments and reactions everywhere will be deleted.",
        "Your profile, friends and profile photo will be removed, and you'll leave every album.",
    ].filter((line): line is string => line !== null);

    return (
        <ScrollView
            contentInsetAdjustmentBehavior="automatic"
            style={{ flex: 1, backgroundColor: colors.background }}
            contentContainerStyle={styles.content}
        >
            <View style={styles.header}>
                <PlatformIcon name="delete" size={40} color={colors.danger} />
                <Text style={[styles.title, { color: colors.text }]}>Delete Your Account</Text>
                <Text style={[styles.body, styles.centered, { color: colors.caption }]}>
                    {`Deletion happens after ${preview.graceDays} days. Sign back in before then to cancel it and get everything back.`}
                </Text>
            </View>

            <View style={[styles.card, { backgroundColor: colors.surface }]}>
                <Text style={[styles.cardTitle, { color: colors.text }]}>What gets deleted</Text>
                {bullets.map((line) => (
                    <View key={line} style={styles.bulletRow}>
                        <Text style={[styles.body, { color: colors.caption }]}>•</Text>
                        <Text style={[styles.body, styles.bulletText, { color: colors.text }]}>{line}</Text>
                    </View>
                ))}
            </View>

            {hosted.length > 0 ? (
                <View style={[styles.card, { backgroundColor: colors.surface }]}>
                    <Text style={[styles.cardTitle, { color: colors.text }]}>Albums you host</Text>
                    {hosted.map((album) => (
                        <View key={album._id} style={styles.albumRow}>
                            <Text numberOfLines={1} style={[styles.body, styles.albumTitle, { color: colors.text }]}>
                                {album.title}
                            </Text>
                            <Text style={[styles.body, { color: colors.caption }]}>
                                {album.memberCount === 0 ? "Just you" : plural(album.memberCount, "member")}
                            </Text>
                        </View>
                    ))}
                </View>
            ) : null}

            {profile?.authProvider === "apple" ? (
                <Text style={[styles.note, { color: colors.caption }]}>
                    {"You'll confirm with Apple so Shutterspace stops using your Apple ID."}
                </Text>
            ) : null}

            <Pressable
                testID="delete-account-confirm"
                accessibilityRole="button"
                accessibilityState={{ disabled: deleting }}
                disabled={deleting}
                onPress={confirm}
                style={({ pressed }) => [
                    styles.button,
                    { backgroundColor: colors.danger },
                    (pressed || deleting) && { opacity: 0.6 },
                ]}
            >
                {deleting ? (
                    <ActivityIndicator color="#FFFFFF" />
                ) : (
                    <Text style={styles.buttonText}>Delete Account</Text>
                )}
            </Pressable>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    center: {
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
    },
    content: {
        padding: 20,
        gap: 16,
    },
    header: {
        alignItems: "center",
        gap: 8,
        paddingVertical: 8,
    },
    title: {
        fontSize: 24,
        fontWeight: "700",
    },
    centered: {
        textAlign: "center",
    },
    body: {
        fontSize: 15,
        lineHeight: 21,
    },
    card: {
        borderRadius: 16,
        borderCurve: "continuous",
        padding: 16,
        gap: 10,
    },
    cardTitle: {
        fontSize: 15,
        fontWeight: "600",
    },
    bulletRow: {
        flexDirection: "row",
        gap: 8,
    },
    bulletText: {
        flex: 1,
    },
    albumRow: {
        flexDirection: "row",
        justifyContent: "space-between",
        gap: 12,
    },
    albumTitle: {
        flex: 1,
    },
    note: {
        fontSize: 13,
        textAlign: "center",
    },
    button: {
        height: 52,
        borderRadius: 14,
        borderCurve: "continuous",
        alignItems: "center",
        justifyContent: "center",
        marginTop: 8,
    },
    buttonText: {
        color: "#FFFFFF",
        fontSize: 17,
        fontWeight: "600",
    },
});

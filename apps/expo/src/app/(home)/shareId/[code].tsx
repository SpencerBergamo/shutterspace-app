import Avatar from "@/src/components/Avatar";
import PlatformIcon from "@/src/components/PlatformIcon/platform-icon";
import { useFormSheetBottomInset } from "@/src/components/sheets";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { api } from "@shutterspace/backend/convex/_generated/api";
import type { ShareCodeConnection } from "@shutterspace/backend/types/Friend";
import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";

const COPY: Record<ShareCodeConnection, { body: string; action?: string }> = {
    none: {
        body: "Send a friend request. Once they accept, you can add each other to albums.",
        action: "Add Friend",
    },
    incoming: {
        body: "They already sent you a friend request.",
        action: "Accept Request",
    },
    outgoing: { body: "Request sent. You'll be friends once they accept." },
    friends: { body: "You're already friends." },
    self: { body: "This is your own code. Share it with someone to connect." },
    unavailable: { body: "You can't add this person." },
};

function close() {
    if (router.canGoBack()) router.back();
    else router.replace("/(home)");
}

/**
 * Opened from a scanned QR code or a shared `shutterspace.app/shareId/{code}`
 * link: who it belongs to, and a button to send them a friend request.
 */
export default function ShareProfileScreen() {
    const { code } = useLocalSearchParams<{ code: string }>();
    const { colors } = useAppTheme();
    const bottomInset = useFormSheetBottomInset();
    const result = useQuery(api.friendships.getConnectionByShareCode, code ? { code } : "skip");
    const sendRequest = useMutation(api.friendships.sendFriendRequestByShareCode);
    const [sending, setSending] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const send = async () => {
        if (!code) return;
        setError(null);
        setSending(true);
        try {
            await sendRequest({ code });
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        } catch (e) {
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
            setError(e instanceof ConvexError ? String(e.data) : "Please try again.");
        } finally {
            setSending(false);
        }
    };

    const openFriends = () => {
        router.dismissAll();
        router.push("/(home)/friends");
    };

    let content;
    if (result === undefined) {
        content = <ActivityIndicator color={colors.caption} />;
    } else if (result === null) {
        content = (
            <>
                <View style={[styles.placeholderIcon, { backgroundColor: colors.grey2 }]}>
                    <PlatformIcon name="qrcode" size={36} color={colors.caption} />
                </View>
                <Text style={[styles.title, { color: colors.text }]}>Link Not Found</Text>
                <Text style={[styles.body, { color: colors.caption }]}>
                    {"This code is invalid or was reset. Ask the person who shared it for a new one."}
                </Text>
                <Button label="Done" onPress={close} />
            </>
        );
    } else {
        const { profile, connection } = result;
        const copy = COPY[connection];
        content = (
            <>
                <View pointerEvents="none">
                    <Avatar
                        nickname={profile.nickname}
                        avatarKey={profile.avatarKey}
                        ssoAvatarUrl={profile.ssoAvatarUrl}
                        size={88}
                    />
                </View>
                <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>
                    {profile.nickname}
                </Text>
                <Text style={[styles.body, { color: colors.caption }]}>{copy.body}</Text>
                {error ? (
                    <Text accessibilityRole="alert" style={[styles.body, { color: colors.danger }]}>
                        {error}
                    </Text>
                ) : null}
                {copy.action ? (
                    <Button testID="share-profile-add" label={copy.action} onPress={send} loading={sending} prominent />
                ) : connection === "friends" || connection === "outgoing" ? (
                    <Button label="View Friends" onPress={openFriends} prominent />
                ) : null}
                <Button label={copy.action ? "Not Now" : "Done"} onPress={close} />
            </>
        );
    }

    return (
        <View
            style={[
                styles.screen,
                { backgroundColor: colors.background, paddingBottom: styles.screen.paddingBottom + bottomInset },
            ]}
        >
            {content}
        </View>
    );
}

function Button({
    label,
    onPress,
    loading = false,
    prominent = false,
    testID,
}: {
    label: string;
    onPress: () => void;
    loading?: boolean;
    prominent?: boolean;
    testID?: string;
}) {
    const { colors } = useAppTheme();
    return (
        <Pressable
            testID={testID}
            accessibilityRole="button"
            accessibilityState={{ busy: loading, disabled: loading }}
            disabled={loading}
            onPress={onPress}
            style={({ pressed }) => [
                styles.button,
                { backgroundColor: prominent ? colors.primary : colors.grey2 },
                (pressed || loading) && { opacity: 0.8 },
            ]}
        >
            {loading ? (
                <ActivityIndicator color={prominent ? "#FFFFFF" : colors.text} />
            ) : (
                <Text style={[styles.buttonText, { color: prominent ? "#FFFFFF" : colors.text }]}>{label}</Text>
            )}
        </Pressable>
    );
}

const styles = StyleSheet.create({
    screen: {
        alignItems: "center",
        paddingHorizontal: 24,
        paddingTop: 36,
        paddingBottom: 24,
        gap: 12,
        minHeight: 320,
    },
    placeholderIcon: {
        width: 88,
        height: 88,
        borderRadius: 44,
        alignItems: "center",
        justifyContent: "center",
    },
    title: {
        fontSize: 24,
        fontWeight: "700",
        textAlign: "center",
        marginTop: 4,
    },
    body: {
        fontSize: 16,
        lineHeight: 22,
        textAlign: "center",
        marginBottom: 8,
    },
    button: {
        alignSelf: "stretch",
        height: 52,
        borderRadius: 26,
        alignItems: "center",
        justifyContent: "center",
    },
    buttonText: {
        fontSize: 17,
        fontWeight: "600",
    },
});

import AlbumInvitationCover from "@/src/components/Album/AlbumInvitationCover";
import Avatar from "@/src/components/Avatar";
import PlatformIcon from "@/src/components/PlatformIcon/platform-icon";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { api } from "@shutterspace/backend/convex/_generated/api";
import { ConvexError } from "convex/values";
import { useConvex, useMutation, useQuery } from "convex/react";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { router, Stack, useLocalSearchParams, type ErrorBoundaryProps } from "expo-router";
import { useState, type ReactNode } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type JoinState = "idle" | "joining" | "requested";

function errorMessage(error: unknown): string {
    if (error instanceof ConvexError) return String(error.data);
    if (error instanceof Error) {
        // Convex wraps server errors as "[CONVEX ...] Uncaught Error: <message> at handler ..."
        const match = error.message.match(/Uncaught Error: (.+?)(?:\n|\s+at |$)/);
        return match?.[1] ?? error.message;
    }
    return "Please try again.";
}

function goHome() {
    if (router.canGoBack()) router.back();
    else router.replace("/(home)");
}

/**
 * Opened from a shared `shutterspace.app/invite/{code}` link or the Join sheet:
 * preview the album, then join it (or request to, when the host approves joins).
 */
export default function InviteScreen() {
    const { code } = useLocalSearchParams<{ code: string }>();
    const { colors } = useAppTheme();
    const insets = useSafeAreaInsets();
    const convex = useConvex();

    const invitation = useQuery(api.inviteCodes.openInvite, code ? { code } : "skip");
    const membership = useQuery(
        api.albumMembers.getMembership,
        invitation ? { albumId: invitation.albumId } : "skip",
    );
    const acceptInvite = useMutation(api.inviteCodes.acceptInvite);

    const [joinState, setJoinState] = useState<JoinState>("idle");
    const [error, setError] = useState<string | null>(null);

    const openAlbum = (albumId: string) => router.replace(`/(home)/album/${albumId}`);

    const join = async () => {
        if (!invitation || !code) return;
        setError(null);
        setJoinState("joining");
        try {
            await acceptInvite({ code });
            // Albums that approve joins leave the new membership pending.
            const role = await convex.query(api.albumMembers.getMembership, { albumId: invitation.albumId });
            if (role === "not-a-member") {
                void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                setJoinState("requested");
                return;
            }
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            openAlbum(invitation.albumId);
        } catch (e) {
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
            setError(errorMessage(e));
            setJoinState("idle");
        }
    };

    const header = <Stack.Screen options={{ headerShown: false }} />;

    if (invitation === undefined) {
        return (
            <View style={[styles.centered, { backgroundColor: colors.background }]}>
                {header}
                <ActivityIndicator size="large" color={colors.caption} />
            </View>
        );
    }

    if (invitation === null) {
        return (
            <InviteMessage
                header={header}
                title="Invite not found"
                body="This invite link is invalid or no longer works. Ask the person who sent it for a new one."
            />
        );
    }

    const alreadyMember = membership !== undefined && membership !== "not-a-member";

    return (
        <View style={[styles.screen, { backgroundColor: colors.background }]}>
            {header}
            <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 140 }} bounces={false}>
                <View style={styles.coverWrap}>
                    <AlbumInvitationCover
                        albumId={invitation.albumId}
                        cover={invitation.cover}
                        publicCoverKey={invitation.publicCoverKey}
                        inviteCode={code}
                    />
                    <LinearGradient
                        colors={[colors.background + "00", colors.background]}
                        style={styles.coverFade}
                        pointerEvents="none"
                    />
                </View>

                <View style={styles.body}>
                    <Text style={[styles.eyebrow, { color: colors.primary }]}>
                        {invitation.role === "moderator" ? "YOU'RE INVITED AS A MODERATOR" : "YOU'RE INVITED"}
                    </Text>
                    <Text style={[styles.title, { color: colors.text }]}>{invitation.title}</Text>

                    <View style={styles.senderRow}>
                        <Avatar
                            nickname={invitation.sender}
                            avatarKey={invitation.avatarKey}
                            ssoAvatarUrl={invitation.ssoAvatarUrl}
                            size={28}
                        />
                        <Text style={[styles.sender, { color: colors.caption }]}>
                            Shared by <Text style={{ color: colors.text, fontWeight: "600" }}>{invitation.sender}</Text>
                        </Text>
                    </View>

                    {invitation.description ? (
                        <Text style={[styles.description, { color: colors.text }]}>{invitation.description}</Text>
                    ) : null}

                    {joinState === "requested" ? (
                        <View style={[styles.notice, { backgroundColor: colors.primary + "1F" }]}>
                            <PlatformIcon name="checkmark" size={18} color={colors.primary} />
                            <Text style={[styles.noticeText, { color: colors.text }]}>
                                {"Request sent. You'll see this album on your home screen once the host approves it."}
                            </Text>
                        </View>
                    ) : null}

                    {error ? (
                        <Text accessibilityRole="alert" style={[styles.error, { color: colors.danger }]}>
                            {error}
                        </Text>
                    ) : null}
                </View>
            </ScrollView>

            <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close"
                onPress={goHome}
                hitSlop={10}
                style={[styles.close, { top: insets.top + 8 }]}
            >
                <PlatformIcon name="close" size={18} color="#FFFFFF" />
            </Pressable>

            <View style={[styles.footer, { paddingBottom: insets.bottom + 16, backgroundColor: colors.background }]}>
                {alreadyMember ? (
                    <PrimaryButton label="Open album" onPress={() => openAlbum(invitation.albumId)} />
                ) : joinState === "requested" ? (
                    <PrimaryButton label="Back to albums" onPress={goHome} />
                ) : (
                    <PrimaryButton
                        testID="invite-join"
                        label="Join album"
                        loading={joinState === "joining" || membership === undefined}
                        onPress={join}
                    />
                )}
                {alreadyMember ? (
                    <Text style={[styles.footnote, { color: colors.caption }]}>{"You're already in this album."}</Text>
                ) : null}
            </View>
        </View>
    );
}

function PrimaryButton({
    label,
    onPress,
    loading = false,
    testID,
}: {
    label: string;
    onPress: () => void;
    loading?: boolean;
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
                styles.primaryButton,
                { backgroundColor: colors.primary },
                (pressed || loading) && { opacity: 0.8 },
            ]}
        >
            {loading ? (
                <ActivityIndicator color="#FFFFFF" />
            ) : (
                <Text style={styles.primaryButtonText}>{label}</Text>
            )}
        </Pressable>
    );
}

function InviteMessage({ header, title, body }: { header?: ReactNode; title: string; body: string }) {
    const { colors } = useAppTheme();
    return (
        <View style={[styles.centered, styles.messagePadding, { backgroundColor: colors.background }]}>
            {header}
            <View style={[styles.messageIcon, { backgroundColor: colors.grey2 }]}>
                <PlatformIcon name="ticket" size={36} color={colors.caption} />
            </View>
            <Text style={[styles.messageTitle, { color: colors.text }]}>{title}</Text>
            <Text style={[styles.messageBody, { color: colors.caption }]}>{body}</Text>
            <View style={styles.messageButton}>
                <PrimaryButton label="Back to albums" onPress={goHome} />
            </View>
        </View>
    );
}

/** `openInvite` throws when the invite's album was deleted. */
export function ErrorBoundary({ error }: ErrorBoundaryProps) {
    const deleted = /not found|deleted/i.test(errorMessage(error));
    return (
        <InviteMessage
            title={deleted ? "Album no longer available" : "Couldn't open invite"}
            body={
                deleted
                    ? "The album this invite points to has been deleted."
                    : "Check your connection and try the link again."
            }
        />
    );
}

const styles = StyleSheet.create({
    screen: {
        flex: 1,
    },
    centered: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
    },
    coverWrap: {
        height: 380,
        overflow: "hidden",
    },
    coverFade: {
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
        height: 160,
    },
    body: {
        paddingHorizontal: 24,
        marginTop: -32,
        gap: 12,
    },
    eyebrow: {
        fontSize: 12,
        fontWeight: "800",
        letterSpacing: 1.4,
    },
    title: {
        fontSize: 34,
        fontWeight: "800",
        letterSpacing: -0.8,
    },
    senderRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
    },
    sender: {
        fontSize: 15,
    },
    description: {
        fontSize: 16,
        lineHeight: 23,
        marginTop: 4,
    },
    notice: {
        flexDirection: "row",
        gap: 10,
        padding: 14,
        borderRadius: 16,
        borderCurve: "continuous",
        marginTop: 8,
    },
    noticeText: {
        flex: 1,
        fontSize: 15,
        lineHeight: 21,
    },
    error: {
        fontSize: 15,
        marginTop: 4,
    },
    close: {
        position: "absolute",
        left: 16,
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(0,0,0,0.45)",
    },
    footer: {
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
        paddingHorizontal: 24,
        paddingTop: 12,
        gap: 8,
    },
    footnote: {
        fontSize: 13,
        textAlign: "center",
    },
    primaryButton: {
        height: 56,
        borderRadius: 28,
        alignItems: "center",
        justifyContent: "center",
    },
    primaryButtonText: {
        color: "#FFFFFF",
        fontSize: 17,
        fontWeight: "700",
    },
    messagePadding: {
        paddingHorizontal: 32,
        gap: 12,
    },
    messageIcon: {
        width: 88,
        height: 88,
        borderRadius: 44,
        alignItems: "center",
        justifyContent: "center",
        marginBottom: 8,
    },
    messageTitle: {
        fontSize: 22,
        fontWeight: "700",
        textAlign: "center",
    },
    messageBody: {
        fontSize: 16,
        lineHeight: 23,
        textAlign: "center",
    },
    messageButton: {
        alignSelf: "stretch",
        marginTop: 12,
    },
});

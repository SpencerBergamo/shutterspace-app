import Avatar from "@/src/components/Avatar";
import PlatformIcon from "@/src/components/PlatformIcon/platform-icon";
import { toolbarIcon } from "@/src/components/PlatformIcon/toolbar-icon";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { FriendCodeSheet } from "@/src/components/friends/friend-code-sheet";
import { MenuView } from "@expo/ui/community/menu";
import { api } from "@shutterspace/backend/convex/_generated/api";
import type { FriendEntry } from "@shutterspace/backend/types/Friend";
import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import * as Haptics from "expo-haptics";
import { Stack } from "expo-router";
import { Fragment, useState, type ReactNode } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

const AVATAR_SIZE = 40;

function errorMessage(error: unknown) {
    return error instanceof ConvexError ? String(error.data) : "Please try again.";
}

/**
 * Friends: requests to answer, then friends, then requests still out. Friends
 * are who a Host or Moderator can direct-add to an album; the only way to
 * connect is a share code, so the share sheet is one tap away.
 */
export default function FriendsScreen() {
    const { colors } = useAppTheme();
    const overview = useQuery(api.friendships.getFriendsOverview);
    const respond = useMutation(api.friendships.respondToFriendRequest);
    const removeFriend = useMutation(api.friendships.removeFriend);
    const [sharing, setSharing] = useState(false);
    const openShareSheet = () => {
        void Haptics.selectionAsync();
        setSharing(true);
    };

    const run = (promise: Promise<unknown>, failureTitle: string) => {
        promise
            .then(() => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success))
            .catch((error: unknown) => Alert.alert(failureTitle, errorMessage(error)));
    };

    const confirmRemove = (friend: FriendEntry) => {
        Alert.alert(
            `Remove ${friend.nickname}?`,
            "You'll no longer be able to add each other to albums. Albums you share aren't affected.",
            [
                { text: "Cancel", style: "cancel" },
                {
                    text: "Remove",
                    style: "destructive",
                    onPress: () => run(removeFriend({ friendshipId: friend.friendshipId }), "Couldn't Remove Friend"),
                },
            ],
        );
    };

    const toolbar = (
        <>
            <Stack.Toolbar placement="right">
                <Stack.Toolbar.Button icon={toolbarIcon("qrcode")} accessibilityLabel="My code and scanner" onPress={openShareSheet} />
            </Stack.Toolbar>
            <FriendCodeSheet open={sharing} onClose={() => setSharing(false)} />
        </>
    );

    if (overview === undefined) {
        return (
            <>
                {toolbar}
                <View style={[styles.center, { backgroundColor: colors.background }]}>
                    <ActivityIndicator color={colors.caption} />
                </View>
            </>
        );
    }

    const { friends, incoming, outgoing } = overview;
    const isEmpty = friends.length === 0 && incoming.length === 0 && outgoing.length === 0;

    return (
        <>
            {toolbar}
            <ScrollView
                style={{ flex: 1, backgroundColor: colors.background }}
                contentContainerStyle={styles.content}
                contentInsetAdjustmentBehavior="automatic"
            >
                {/* <ShareCodeCard onPress={openShareSheet} /> */}

                {isEmpty ? (
                    <Text style={[styles.emptyText, { color: colors.caption }]}>
                        {"No friends yet. Share your code with someone, or scan theirs, and you'll be able to add each other to albums."}
                    </Text>
                ) : null}

                {incoming.length > 0 ? (
                    <Section title={`Requests · ${incoming.length}`}>
                        {incoming.map((entry, index) => (
                            <Fragment key={entry.friendshipId}>
                                {index > 0 ? <Divider /> : null}
                                <PersonRow entry={entry} subtitle="Wants to be friends">
                                    <View style={styles.requestButtons}>
                                        <RoundButton
                                            icon="close"
                                            label={`Decline ${entry.nickname}`}
                                            onPress={() =>
                                                run(
                                                    respond({ friendshipId: entry.friendshipId, accept: false }),
                                                    "Couldn't Decline Request",
                                                )
                                            }
                                        />
                                        <RoundButton
                                            icon="checkmark"
                                            label={`Accept ${entry.nickname}`}
                                            prominent
                                            onPress={() =>
                                                run(
                                                    respond({ friendshipId: entry.friendshipId, accept: true }),
                                                    "Couldn't Accept Request",
                                                )
                                            }
                                        />
                                    </View>
                                </PersonRow>
                            </Fragment>
                        ))}
                    </Section>
                ) : null}

                {friends.length > 0 ? (
                    <Section
                        title={`${friends.length} ${friends.length === 1 ? "Friend" : "Friends"}`}
                    >
                        {friends.map((entry, index) => (
                            <Fragment key={entry.friendshipId}>
                                {index > 0 ? <Divider /> : null}
                                <MenuView
                                    actions={[
                                        {
                                            id: "remove",
                                            title: "Remove Friend",
                                            image: toolbarIcon("personRemove"),
                                            attributes: { destructive: true },
                                        },
                                    ]}
                                    onPressAction={() => confirmRemove(entry)}
                                >
                                    <PersonRow entry={entry}>
                                        <PlatformIcon name="more" size={18} color={colors.caption} />
                                    </PersonRow>
                                </MenuView>
                            </Fragment>
                        ))}
                    </Section>
                ) : null}

                {outgoing.length > 0 ? (
                    <Section title="Sent" footer="They'll show up as friends once they accept.">
                        {outgoing.map((entry, index) => (
                            <Fragment key={entry.friendshipId}>
                                {index > 0 ? <Divider /> : null}
                                <PersonRow entry={entry} subtitle="Request sent">
                                    <Pressable
                                        accessibilityRole="button"
                                        accessibilityLabel={`Cancel request to ${entry.nickname}`}
                                        hitSlop={8}
                                        onPress={() =>
                                            run(removeFriend({ friendshipId: entry.friendshipId }), "Couldn't Cancel Request")
                                        }
                                    >
                                        <Text style={[styles.linkText, { color: colors.primary }]}>Cancel</Text>
                                    </Pressable>
                                </PersonRow>
                            </Fragment>
                        ))}
                    </Section>
                ) : null}
            </ScrollView>
        </>
    );
}

function Section({ title, footer, children }: { title: string; footer?: string; children: ReactNode }) {
    const { colors } = useAppTheme();
    return (
        <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.caption }]}>{title.toUpperCase()}</Text>
            <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>{children}</View>
            {footer ? <Text style={[styles.footer, { color: colors.caption }]}>{footer}</Text> : null}
        </View>
    );
}

function Divider() {
    const { colors } = useAppTheme();
    return <View style={[styles.divider, { backgroundColor: colors.border }]} />;
}

function PersonRow({ entry, subtitle, children }: { entry: FriendEntry; subtitle?: string; children?: ReactNode }) {
    const { colors } = useAppTheme();
    return (
        <View style={styles.row} testID={`friend-${entry._id}`}>
            {/* Avatar is itself touchable; keep presses on the row. */}
            <View pointerEvents="none">
                <Avatar
                    nickname={entry.nickname}
                    avatarKey={entry.avatarKey}
                    ssoAvatarUrl={entry.ssoAvatarUrl}
                    size={AVATAR_SIZE}
                />
            </View>
            <View style={styles.rowText}>
                <Text numberOfLines={1} style={[styles.name, { color: colors.text }]}>
                    {entry.nickname}
                </Text>
                {subtitle ? (
                    <Text numberOfLines={1} style={[styles.subtitle, { color: colors.caption }]}>
                        {subtitle}
                    </Text>
                ) : null}
            </View>
            {children}
        </View>
    );
}

function RoundButton({
    icon,
    label,
    onPress,
    prominent = false,
}: {
    icon: "close" | "checkmark";
    label: string;
    onPress: () => void;
    prominent?: boolean;
}) {
    const { colors } = useAppTheme();
    return (
        <Pressable
            accessibilityRole="button"
            accessibilityLabel={label}
            hitSlop={4}
            onPress={onPress}
            style={({ pressed }) => [
                styles.roundButton,
                { backgroundColor: prominent ? colors.primary : colors.grey2 },
                pressed && { opacity: 0.7 },
            ]}
        >
            <PlatformIcon name={icon} size={16} color={prominent ? "#FFFFFF" : colors.text} />
        </Pressable>
    );
}

const styles = StyleSheet.create({
    center: {
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
    },
    content: {
        padding: 16,
        gap: 24,
    },
    codeCard: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        padding: 14,
        borderRadius: 18,
        borderCurve: "continuous",
        borderWidth: StyleSheet.hairlineWidth,
    },
    codeIcon: {
        width: 44,
        height: 44,
        borderRadius: 12,
        borderCurve: "continuous",
        alignItems: "center",
        justifyContent: "center",
    },
    emptyText: {
        fontSize: 15,
        lineHeight: 21,
        textAlign: "center",
        paddingHorizontal: 16,
    },
    section: {
        gap: 6,
    },
    sectionTitle: {
        fontSize: 13,
        fontWeight: "500",
        paddingHorizontal: 16,
    },
    card: {
        borderRadius: 18,
        borderCurve: "continuous",
        borderWidth: StyleSheet.hairlineWidth,
        overflow: "hidden",
    },
    footer: {
        fontSize: 13,
        lineHeight: 18,
        paddingHorizontal: 16,
    },
    row: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingHorizontal: 16,
        paddingVertical: 10,
    },
    rowText: {
        flex: 1,
        gap: 1,
    },
    name: {
        fontSize: 16,
        fontWeight: "600",
    },
    subtitle: {
        fontSize: 13,
    },
    divider: {
        height: StyleSheet.hairlineWidth,
        marginLeft: 16 + AVATAR_SIZE + 12,
    },
    requestButtons: {
        flexDirection: "row",
        gap: 8,
    },
    roundButton: {
        width: 34,
        height: 34,
        borderRadius: 17,
        alignItems: "center",
        justifyContent: "center",
    },
    linkText: {
        fontSize: 15,
        fontWeight: "600",
    },
});

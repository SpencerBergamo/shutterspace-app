import { FriendCodeSheet } from "@/src/components/friends/friend-code-sheet";
import { FriendsList } from "@/src/components/friends/friends-list";
import { FriendsToolbar } from "@/src/components/toolbars";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { api } from "@shutterspace/backend/convex/_generated/api";
import type { FriendEntry } from "@shutterspace/backend/types/Friend";
import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import * as Haptics from "expo-haptics";
import { useState } from "react";
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from "react-native";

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
            <FriendsToolbar onShowCode={openShareSheet} />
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
            {isEmpty ? (
                <ScrollView
                    style={{ flex: 1, backgroundColor: colors.background }}
                    contentContainerStyle={styles.emptyContent}
                    contentInsetAdjustmentBehavior="automatic"
                >
                    <Text style={[styles.emptyText, { color: colors.caption }]}>
                        {"No friends yet. Share your code with someone, or scan theirs, and you'll be able to add each other to albums."}
                    </Text>
                </ScrollView>
            ) : (
                <FriendsList
                    overview={overview}
                    onRemove={confirmRemove}
                    onAccept={({ friendshipId }) =>
                        run(respond({ friendshipId, accept: true }), "Couldn't Accept Request")
                    }
                    onDecline={({ friendshipId }) =>
                        run(respond({ friendshipId, accept: false }), "Couldn't Decline Request")
                    }
                    onCancelRequest={({ friendshipId }) =>
                        run(removeFriend({ friendshipId }), "Couldn't Cancel Request")
                    }
                />
            )}
        </>
    );
}

const styles = StyleSheet.create({
    center: {
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
    },
    emptyContent: {
        padding: 16,
    },
    emptyText: {
        fontSize: 15,
        lineHeight: 21,
        textAlign: "center",
        paddingHorizontal: 16,
    },
});

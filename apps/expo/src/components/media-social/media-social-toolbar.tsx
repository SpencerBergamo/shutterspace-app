import { toolbarIcon } from "@/src/components/PlatformIcon/toolbar-icon";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { api } from "@shutterspace/backend/convex/_generated/api";
import type { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import * as Haptics from "expo-haptics";
import { router, Stack } from "expo-router";
import { Alert, Pressable, StyleSheet, Text } from "react-native";
import { countLabel } from "./comment-thread";

/** The viewer is always black, so toolbar content is always light. */
const ON_MEDIA = "#fff";
const SUMMARY_WIDTH = 168;

interface MediaSocialToolbarProps {
    albumId: Id<"albums">;
    mediaId: Id<"media">;
}

/** Bottom toolbar on the media viewer: like, counts, and the way into comments. */
export function MediaSocialToolbar({ albumId, mediaId }: MediaSocialToolbarProps) {
    const { colors } = useAppTheme();
    const likes = useQuery(api.likes.getMediaLikes, { mediaId });
    const commentCount = useQuery(api.comment.getMediaCommentCount, { mediaId });
    const toggleLike = useMutation(api.likes.toggleLike).withOptimisticUpdate((store, args) => {
        const current = store.getQuery(api.likes.getMediaLikes, args);
        if (!current) return;
        store.setQuery(api.likes.getMediaLikes, args, {
            likedByMe: !current.likedByMe,
            count: Math.max(0, current.count + (current.likedByMe ? -1 : 1)),
        });
    });

    const liked = likes?.likedByMe ?? false;
    const summary = [countLabel(likes?.count ?? 0, "like"), countLabel(commentCount ?? 0, "comment")]
        .filter(Boolean)
        .join(" · ");

    const onLike = () => {
        void Haptics.impactAsync(liked ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Medium);
        toggleLike({ mediaId }).catch((error: unknown) => {
            const message = error instanceof ConvexError ? String(error.data) : "Please try again.";
            Alert.alert(liked ? "Couldn't remove like" : "Couldn't like", message);
        });
    };

    const openComments = () => {
        void Haptics.selectionAsync();
        router.push({ pathname: "/album/[id]/comments/[mediaId]", params: { id: albumId, mediaId } });
    };

    return (
        <Stack.Toolbar placement="bottom" tintColor={ON_MEDIA} backgroundColor={colors.surface}>
            <Stack.Toolbar.Button
                icon={toolbarIcon(liked ? "liked" : "like")}
                tintColor={liked ? colors.danger : ON_MEDIA}
                accessibilityLabel={liked ? "Unlike" : "Like"}
                disabled={likes === undefined}
                onPress={onLike}
            />
            <Stack.Toolbar.Spacer />
            <Stack.Toolbar.View hidesSharedBackground hidden={!summary}>
                <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${summary}. Show comments`}
                    onPress={openComments}
                    hitSlop={8}
                    style={({ pressed }) => [styles.summary, pressed && { opacity: 0.6 }]}
                >
                    <Text numberOfLines={1} style={styles.summaryText}>
                        {summary}
                    </Text>
                </Pressable>
            </Stack.Toolbar.View>
            <Stack.Toolbar.Spacer />
            <Stack.Toolbar.Button
                icon={toolbarIcon("comment")}
                accessibilityLabel="Comments"
                onPress={openComments}
            />
        </Stack.Toolbar>
    );
}

const styles = StyleSheet.create({
    summary: {
        width: SUMMARY_WIDTH,
        height: 32,
        justifyContent: "center",
        alignItems: "center",
    },
    summaryText: {
        color: ON_MEDIA,
        fontSize: 15,
        fontWeight: "600",
        fontVariant: ["tabular-nums"],
    },
});

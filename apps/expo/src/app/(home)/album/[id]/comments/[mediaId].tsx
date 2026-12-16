import { AlbumErrorBoundary } from "@/src/components/albums/album-route";
import { CommentComposer } from "@/src/components/media-social/comment-composer";
import { CommentRow } from "@/src/components/media-social/comment-row";
import {
    countLabel,
    threadComments,
    type CommentRow as CommentRowData,
    type MediaComment,
} from "@/src/components/media-social/comment-thread";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { api } from "@shutterspace/backend/convex/_generated/api";
import type { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { useLocalSearchParams } from "expo-router";
import { useCallback, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, FlatList, StyleSheet, Text, TextInput, View } from "react-native";
import { KeyboardAvoidingView, useKeyboardState } from "react-native-keyboard-controller";

export { AlbumErrorBoundary as ErrorBoundary };

function errorMessage(error: unknown) {
    return error instanceof ConvexError ? String(error.data) : "Please try again.";
}

/** Sheet over the media viewer: the item's comments and a composer. */
export default function MediaCommentsScreen() {
    const { colors } = useAppTheme();
    const params = useLocalSearchParams<{ id: string; mediaId: string }>();
    const mediaId = params.mediaId as Id<"media">;

    const comments = useQuery(api.comment.getMediaComments, { mediaId });
    const addComment = useMutation(api.comment.addComment);
    const deleteComment = useMutation(api.comment.deleteComment).withOptimisticUpdate((store, { commentId }) => {
        const current = store.getQuery(api.comment.getMediaComments, { mediaId });
        if (!current) return;
        // Deleting a top-level comment takes its replies with it.
        store.setQuery(
            api.comment.getMediaComments,
            { mediaId },
            current.filter((c) => c._id !== commentId && c.parentCommentId !== commentId),
        );
    });

    const [text, setText] = useState("");
    const [replyTo, setReplyTo] = useState<MediaComment | null>(null);
    const [sending, setSending] = useState(false);
    const inputRef = useRef<TextInput>(null);
    const listRef = useRef<FlatList<CommentRowData>>(null);
    /** Set when posting a top-level comment, which lands at the end of the list. */
    const scrollToEndOnUpdate = useRef(false);
    const keyboardOpen = useKeyboardState((state) => state.isVisible);

    const rows = useMemo(() => (comments ? threadComments(comments) : []), [comments]);

    // The comment being answered can be deleted by its author or a moderator meanwhile.
    const replyTarget = replyTo && comments?.some((c) => c._id === replyTo._id) ? replyTo : null;

    const onReply = useCallback((comment: MediaComment) => {
        setReplyTo(comment);
        inputRef.current?.focus();
    }, []);

    const onCopy = useCallback((comment: MediaComment) => {
        void Clipboard.setStringAsync(comment.text);
    }, []);

    const onDelete = useCallback(
        (comment: MediaComment) => {
            const hasReplies = comments?.some((c) => c.parentCommentId === comment._id) ?? false;
            Alert.alert(
                "Delete Comment?",
                hasReplies ? "Its replies will be deleted too. This can't be undone." : "This can't be undone.",
                [
                    { text: "Cancel", style: "cancel" },
                    {
                        text: "Delete",
                        style: "destructive",
                        onPress: () => {
                            deleteComment({ commentId: comment._id }).catch((error: unknown) =>
                                Alert.alert("Couldn't delete comment", errorMessage(error)),
                            );
                        },
                    },
                ],
            );
        },
        [comments, deleteComment],
    );

    const onSend = async () => {
        const body = text.trim();
        if (!body || sending) return;
        // Replies always attach to the thread's top-level comment (one level of threading).
        const parentCommentId = replyTarget ? (replyTarget.parentCommentId ?? replyTarget._id) : undefined;

        setSending(true);
        try {
            await addComment({ mediaId, text: body, parentCommentId });
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            setText("");
            setReplyTo(null);
            scrollToEndOnUpdate.current = !parentCommentId;
        } catch (error) {
            Alert.alert("Couldn't post comment", errorMessage(error));
        } finally {
            setSending(false);
        }
    };

    const renderItem = useCallback(
        ({ item }: { item: CommentRowData }) => (
            <CommentRow
                comment={item.comment}
                isReply={item.isReply}
                onReply={onReply}
                onCopy={onCopy}
                onDelete={onDelete}
            />
        ),
        [onReply, onCopy, onDelete],
    );

    const title = countLabel(comments?.length ?? 0, "Comment") || "Comments";

    return (
        <View style={[styles.root, { backgroundColor: colors.background }]}>
            <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
                {title}
            </Text>
            <KeyboardAvoidingView behavior="padding" style={styles.root}>
                {comments === undefined ? (
                    <View style={styles.center}>
                        <ActivityIndicator color={colors.caption} />
                    </View>
                ) : comments === null ? (
                    <View style={styles.center}>
                        <Text style={[styles.message, { color: colors.caption }]}>
                            This item is no longer available.
                        </Text>
                    </View>
                ) : (
                    <FlatList
                        ref={listRef}
                        testID="comment-list"
                        data={rows}
                        keyExtractor={(row) => row.comment._id}
                        renderItem={renderItem}
                        keyboardShouldPersistTaps="handled"
                        keyboardDismissMode="interactive"
                        contentContainerStyle={rows.length === 0 ? styles.emptyContainer : styles.listContent}
                        onContentSizeChange={() => {
                            if (!scrollToEndOnUpdate.current) return;
                            scrollToEndOnUpdate.current = false;
                            listRef.current?.scrollToEnd({ animated: true });
                        }}
                        ListEmptyComponent={
                            <View style={styles.center}>
                                <Text style={[styles.emptyTitle, { color: colors.text }]}>No comments yet</Text>
                                <Text style={[styles.message, { color: colors.caption }]}>
                                    Start the conversation.
                                </Text>
                            </View>
                        }
                    />
                )}
                {comments ? (
                    <CommentComposer
                        ref={inputRef}
                        value={text}
                        onChangeText={setText}
                        onSend={onSend}
                        sending={sending}
                        replyingTo={replyTarget ? (replyTarget.author?.nickname ?? "Deleted user") : null}
                        onCancelReply={() => setReplyTo(null)}
                        keyboardOpen={keyboardOpen}
                    />
                ) : null}
            </KeyboardAvoidingView>
        </View>
    );
}

const styles = StyleSheet.create({
    root: {
        flex: 1,
    },
    title: {
        fontSize: 17,
        fontWeight: "600",
        textAlign: "center",
        paddingTop: 20,
        paddingBottom: 8,
    },
    center: {
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
        paddingHorizontal: 32,
        gap: 4,
    },
    listContent: {
        paddingVertical: 8,
    },
    emptyContainer: {
        flexGrow: 1,
    },
    emptyTitle: {
        fontSize: 17,
        fontWeight: "600",
    },
    message: {
        fontSize: 15,
        textAlign: "center",
    },
});

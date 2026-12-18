import { useAppTheme } from "@/src/context/AppThemeContext";
import { BottomSheet } from "@expo/ui/community/bottom-sheet";
import { api } from "@shutterspace/backend/convex/_generated/api";
import type { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { useCallback, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, FlatList, Keyboard, StyleSheet, Text, TextInput, View } from "react-native";
import { CommentComposer } from "./comment-composer";
import { CommentRow } from "./comment-row";
import { countLabel, threadComments, type CommentRow as CommentRowData, type MediaComment } from "./comment-thread";

function errorMessage(error: unknown) {
    return error instanceof ConvexError ? String(error.data) : "Please try again.";
}

const SNAP_POINTS = ["60%", "100%"];
/** How far (pt) a touch can move and still count as a tap. */
const TAP_SLOP = 10;

interface CommentsSheetProps {
    /** The media whose comments to show; fixed while the sheet is open (the viewer can't page under it). */
    mediaId: Id<"media"> | undefined;
    open: boolean;
    onClose: () => void;
    /** False while the album awaits deletion: comments are read-only (ADR-0005). */
    canComment?: boolean;
}

/** Comments for the media viewer, in Expo UI's native sheet (half, then full height). */
export function CommentsSheet({ mediaId, open, onClose, canComment = true }: CommentsSheetProps) {
    const { colors } = useAppTheme();

    return (
        <BottomSheet
            index={open && mediaId ? 0 : -1}
            snapPoints={SNAP_POINTS}
            enablePanDownToClose
            backgroundStyle={{ backgroundColor: colors.background }}
            onClose={onClose}
        >
            {/* Mounted only while open, so the queries don't run behind the viewer. */}
            {open && mediaId ? <CommentsContent mediaId={mediaId} canComment={canComment} /> : null}
        </BottomSheet>
    );
}

function CommentsContent({ mediaId, canComment }: { mediaId: Id<"media">; canComment: boolean }) {
    const { colors } = useAppTheme();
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
    /** Where the current touch on the list started, and whether it pressed Reply. */
    const listTouch = useRef<{ x: number; y: number; replied: boolean } | null>(null);

    const rows = useMemo(() => (comments ? threadComments(comments) : []), [comments]);

    // The comment being answered can be deleted by its author or a moderator meanwhile.
    const replyTarget = replyTo && comments?.some((c) => c._id === replyTo._id) ? replyTo : null;

    const onReply = useCallback((comment: MediaComment) => {
        if (listTouch.current) listTouch.current.replied = true;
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
            if (!parentCommentId) scrollToEndOnUpdate.current = true;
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
                onReply={canComment ? onReply : undefined}
                onCopy={onCopy}
                onDelete={onDelete}
            />
        ),
        [onReply, onCopy, onDelete, canComment],
    );

    const title = countLabel(comments?.length ?? 0, "Comment") || "Comments";

    return (
        // The native sheet keeps its content clear of the keyboard and home indicator.
        <View style={styles.root}>
            <Text
                accessibilityRole="header"
                style={[styles.title, { color: colors.text, borderBottomColor: colors.border }]}
            >
                {title}
            </Text>
            {comments === undefined ? (
                <View style={styles.status}>
                    <ActivityIndicator color={colors.caption} />
                </View>
            ) : comments === null ? (
                <View style={styles.status}>
                    <Text style={[styles.message, { color: colors.caption }]}>This item is no longer available.</Text>
                </View>
            ) : (
                <FlatList
                    ref={listRef}
                    testID="comment-list"
                    style={styles.list}
                    data={rows}
                    keyExtractor={(row) => row.comment._id}
                    renderItem={renderItem}
                    // Inside the native sheet, "handled" lets the list take a tap on Reply while the
                    // keyboard is up, so the tap only closed the keyboard. Let every tap through, and
                    // close the keyboard ourselves on a tap that wasn't on Reply.
                    keyboardShouldPersistTaps="always"
                    onTouchStart={({ nativeEvent }) => {
                        listTouch.current = { x: nativeEvent.pageX, y: nativeEvent.pageY, replied: false };
                    }}
                    onTouchEnd={({ nativeEvent }) => {
                        const touch = listTouch.current;
                        listTouch.current = null;
                        if (!touch) return;
                        // A drag scrolls (or closes the keyboard interactively); only taps count.
                        if (Math.abs(nativeEvent.pageX - touch.x) > TAP_SLOP) return;
                        if (Math.abs(nativeEvent.pageY - touch.y) > TAP_SLOP) return;
                        // Reply's press handler runs during this same touch end; check once it has.
                        setTimeout(() => {
                            if (!touch.replied) Keyboard.dismiss();
                        }, 0);
                    }}
                    keyboardDismissMode="interactive"
                    contentContainerStyle={styles.listContent}
                    onContentSizeChange={() => {
                        if (!scrollToEndOnUpdate.current) return;
                        scrollToEndOnUpdate.current = false;
                        listRef.current?.scrollToEnd({ animated: true });
                    }}
                    ListEmptyComponent={
                        <View style={styles.empty}>
                            <Text style={[styles.emptyTitle, { color: colors.text }]}>No comments yet</Text>
                            <Text style={[styles.message, { color: colors.caption }]}>Start the conversation.</Text>
                        </View>
                    }
                />
            )}
            {comments && !canComment ? (
                <Text style={[styles.message, styles.closedNotice, { color: colors.caption, borderTopColor: colors.border }]}>
                    This album is scheduled for deletion, so new comments are closed.
                </Text>
            ) : comments ? (
                <CommentComposer
                    ref={inputRef}
                    value={text}
                    onChangeText={setText}
                    onSend={onSend}
                    sending={sending}
                    replyingTo={replyTarget ? (replyTarget.author?.nickname ?? "Deleted user") : null}
                    onCancelReply={() => setReplyTo(null)}
                />
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    root: {
        flex: 1,
    },
    closedNotice: {
        textAlign: "center",
        paddingHorizontal: 24,
        paddingVertical: 16,
        borderTopWidth: StyleSheet.hairlineWidth,
    },
    title: {
        fontSize: 17,
        fontWeight: "600",
        textAlign: "center",
        paddingBottom: 12,
        borderBottomWidth: StyleSheet.hairlineWidth,
    },
    list: {
        flex: 1,
    },
    listContent: {
        flexGrow: 1,
        paddingVertical: 8,
    },
    status: {
        flex: 1,
        paddingTop: 56,
        alignItems: "center",
        paddingHorizontal: 32,
    },
    empty: {
        alignItems: "center",
        paddingTop: 48,
        paddingHorizontal: 32,
        gap: 4,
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

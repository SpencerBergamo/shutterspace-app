import Avatar from "@/src/components/Avatar";
import { toolbarIcon } from "@/src/components/PlatformIcon/toolbar-icon";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { formatRelativeTime } from "@/src/utils/formatters";
import { MenuView, type MenuAction } from "@expo/ui/community/menu";
import { memo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { MediaComment } from "./comment-thread";

const AVATAR = 36;
const REPLY_AVATAR = 28;
const GUTTER = 16;
const GAP = 10;

interface CommentRowProps {
    comment: MediaComment;
    isReply: boolean;
    /** Omitted when replies are closed (album awaiting deletion). */
    onReply?: (comment: MediaComment) => void;
    onCopy: (comment: MediaComment) => void;
    onDelete: (comment: MediaComment) => void;
}

/** One comment; long-press opens a native menu with Reply, Copy and (if allowed) Delete. */
export const CommentRow = memo(function CommentRow({ comment, isReply, onReply, onCopy, onDelete }: CommentRowProps) {
    const { colors } = useAppTheme();
    const name = comment.author?.nickname ?? "Deleted user";

    const actions: MenuAction[] = [
        { id: "reply", title: "Reply", image: toolbarIcon("reply"), attributes: { hidden: !onReply } },
        { id: "copy", title: "Copy Text", image: toolbarIcon("copy") },
        {
            id: "delete",
            title: "Delete Comment",
            image: toolbarIcon("delete"),
            attributes: { destructive: true, hidden: !comment.canDelete },
        },
    ];

    return (
        <MenuView
            shouldOpenOnLongPress
            actions={actions}
            onPressAction={({ nativeEvent }) => {
                if (nativeEvent.event === "reply") onReply?.(comment);
                else if (nativeEvent.event === "copy") onCopy(comment);
                else if (nativeEvent.event === "delete") onDelete(comment);
            }}
        >
            <View
                testID={`comment-${comment._id}`}
                style={[
                    styles.row,
                    { backgroundColor: colors.background },
                    isReply && { paddingLeft: GUTTER + AVATAR + GAP },
                ]}
            >
                {/* Avatar is itself touchable; keep presses on the row. */}
                <View pointerEvents="none">
                    <Avatar
                        nickname={name}
                        avatarKey={comment.author?.avatarKey}
                        ssoAvatarUrl={comment.author?.ssoAvatarUrl}
                        size={isReply ? REPLY_AVATAR : AVATAR}
                    />
                </View>
                <View style={styles.body}>
                    <Text style={[styles.meta, { color: colors.caption }]} numberOfLines={1}>
                        <Text style={[styles.name, { color: colors.text }]}>{name}</Text>
                        {"  "}
                        {formatRelativeTime(comment.createdAt)}
                    </Text>
                    <Text style={[styles.text, { color: colors.text }]}>{comment.text}</Text>
                    {onReply ? (
                        <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Reply to ${name}`}
                            hitSlop={8}
                            onPress={() => onReply(comment)}
                            style={({ pressed }) => [styles.replyButton, pressed && { opacity: 0.5 }]}
                        >
                            <Text style={[styles.replyText, { color: colors.caption }]}>Reply</Text>
                        </Pressable>
                    ) : null}
                </View>
            </View>
        </MenuView>
    );
});

const styles = StyleSheet.create({
    row: {
        flexDirection: "row",
        gap: GAP,
        paddingHorizontal: GUTTER,
        paddingVertical: 8,
    },
    body: {
        flex: 1,
        gap: 2,
    },
    meta: {
        fontSize: 13,
    },
    name: {
        fontSize: 14,
        fontWeight: "600",
    },
    text: {
        fontSize: 15,
        lineHeight: 20,
    },
    replyButton: {
        alignSelf: "flex-start",
        marginTop: 2,
    },
    replyText: {
        fontSize: 13,
        fontWeight: "600",
    },
});

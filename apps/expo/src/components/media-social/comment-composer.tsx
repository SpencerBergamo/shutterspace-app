import PlatformIcon from "@/src/components/PlatformIcon/platform-icon";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { MAX_COMMENT_LENGTH } from "@shutterspace/backend/types/Comment";
import { forwardRef } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const SEND_SIZE = 32;

interface CommentComposerProps {
    value: string;
    onChangeText: (text: string) => void;
    onSend: () => void;
    sending: boolean;
    replyingTo: string | null;
    onCancelReply: () => void;
    keyboardOpen: boolean;
}

/** Comment input pinned under the list; shows who you're replying to, if anyone. */
export const CommentComposer = forwardRef<TextInput, CommentComposerProps>(function CommentComposer(
    { value, onChangeText, onSend, sending, replyingTo, onCancelReply, keyboardOpen },
    ref,
) {
    const { colors } = useAppTheme();
    const insets = useSafeAreaInsets();
    const canSend = value.trim().length > 0 && !sending;

    return (
        <View
            style={[
                styles.container,
                {
                    borderTopColor: colors.border,
                    backgroundColor: colors.background,
                    // The home indicator only needs clearing while the keyboard is down.
                    paddingBottom: keyboardOpen ? 8 : Math.max(insets.bottom, 8),
                },
            ]}
        >
            {replyingTo ? (
                <View style={styles.replyBanner}>
                    <Text style={[styles.replyText, { color: colors.caption }]} numberOfLines={1}>
                        Replying to <Text style={{ fontWeight: "600", color: colors.text }}>{replyingTo}</Text>
                    </Text>
                    <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Cancel reply"
                        hitSlop={10}
                        onPress={onCancelReply}
                    >
                        <PlatformIcon name="close" size={16} color={colors.caption} />
                    </Pressable>
                </View>
            ) : null}
            <View style={[styles.field, { backgroundColor: colors.grey3, borderColor: colors.border }]}>
                <TextInput
                    ref={ref}
                    testID="comment-input"
                    value={value}
                    onChangeText={onChangeText}
                    placeholder={replyingTo ? `Reply to ${replyingTo}…` : "Add a comment…"}
                    placeholderTextColor={colors.caption}
                    style={[styles.input, { color: colors.text }]}
                    multiline
                    maxLength={MAX_COMMENT_LENGTH}
                    submitBehavior="newline"
                />
                <Pressable
                    testID="comment-send"
                    accessibilityRole="button"
                    accessibilityLabel="Post comment"
                    accessibilityState={{ disabled: !canSend }}
                    disabled={!canSend}
                    onPress={onSend}
                    style={({ pressed }) => [
                        styles.send,
                        { backgroundColor: canSend ? colors.primary : colors.grey2 },
                        pressed && { opacity: 0.7 },
                    ]}
                >
                    {sending ? (
                        <ActivityIndicator size="small" color="#fff" />
                    ) : (
                        <PlatformIcon name="send" size={18} color="#fff" />
                    )}
                </Pressable>
            </View>
        </View>
    );
});

const styles = StyleSheet.create({
    container: {
        borderTopWidth: StyleSheet.hairlineWidth,
        paddingHorizontal: 12,
        paddingTop: 8,
        gap: 6,
    },
    replyBanner: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingHorizontal: 4,
    },
    replyText: {
        fontSize: 13,
        flexShrink: 1,
    },
    field: {
        flexDirection: "row",
        alignItems: "flex-end",
        borderWidth: StyleSheet.hairlineWidth,
        borderRadius: 20,
        borderCurve: "continuous",
        paddingLeft: 14,
        paddingRight: 4,
        paddingVertical: 4,
        minHeight: 40,
    },
    input: {
        flex: 1,
        fontSize: 16,
        maxHeight: 120,
        paddingTop: 6,
        paddingBottom: 6,
    },
    send: {
        width: SEND_SIZE,
        height: SEND_SIZE,
        borderRadius: SEND_SIZE / 2,
        alignItems: "center",
        justifyContent: "center",
    },
});

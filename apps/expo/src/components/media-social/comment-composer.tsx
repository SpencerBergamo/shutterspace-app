import { SHEET_INSET, useSheetAutoFocus, useSheetFooterInset } from "@/src/components/sheets";
import PlatformIcon from "@/src/components/PlatformIcon/platform-icon";
import type { PlatformIconName } from "@/src/components/PlatformIcon/platform-icon.types";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { MAX_COMMENT_LENGTH } from "@shutterspace/backend/types/Comment";
import { forwardRef, useImperativeHandle, useRef } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";

const SEND_SIZE = 32;

interface CommentComposerProps {
    value: string;
    onChangeText: (text: string) => void;
    onSend: () => void;
    sending: boolean;
    replyingTo?: string | null;
    onCancelReply?: () => void;
    /** Defaults suit comments; the caption sheet reuses this field with its own. */
    placeholder?: string;
    sendLabel?: string;
    sendIcon?: PlatformIconName;
    maxLength?: number;
    /** Whether Send is enabled; by default, once there is text and nothing is sending. */
    canSend?: boolean;
    /** Open the keyboard as the sheet opens. */
    autoFocus?: boolean;
    testID?: string;
}

/** Input pinned to the bottom of a sheet (comments, caption); shows who you're replying to, if anyone. */
export const CommentComposer = forwardRef<TextInput, CommentComposerProps>(function CommentComposer(
    {
        value,
        onChangeText,
        onSend,
        sending,
        replyingTo = null,
        onCancelReply,
        placeholder = "Add a comment…",
        sendLabel = "Post comment",
        sendIcon = "send",
        maxLength = MAX_COMMENT_LENGTH,
        canSend: canSendProp,
        autoFocus = false,
        testID = "comment",
    },
    ref,
) {
    const { colors } = useAppTheme();
    const inputRef = useRef<TextInput>(null);
    useImperativeHandle(ref, () => inputRef.current as TextInput, []);
    const nativeAutoFocus = useSheetAutoFocus(inputRef, autoFocus);
    const footerInset = useSheetFooterInset();
    const canSend = (canSendProp ?? value.trim().length > 0) && !sending;

    return (
        <View
            style={[
                styles.container,
                {
                    borderTopColor: colors.border,
                    backgroundColor: colors.background,
                    paddingBottom: 8 + footerInset,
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
                    ref={inputRef}
                    testID={`${testID}-input`}
                    value={value}
                    onChangeText={onChangeText}
                    placeholder={replyingTo ? `Reply to ${replyingTo}…` : placeholder}
                    placeholderTextColor={colors.caption}
                    style={[styles.input, { color: colors.text }]}
                    multiline
                    maxLength={maxLength}
                    autoFocus={nativeAutoFocus}
                    submitBehavior="newline"
                    autoCapitalize="sentences"
                />
                <Pressable
                    testID={`${testID}-send`}
                    accessibilityRole="button"
                    accessibilityLabel={sendLabel}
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
                        <PlatformIcon name={sendIcon} size={18} color="#fff" />
                    )}
                </Pressable>
            </View>
        </View>
    );
});

const styles = StyleSheet.create({
    container: {
        borderTopWidth: StyleSheet.hairlineWidth,
        paddingHorizontal: SHEET_INSET,
        paddingVertical: 8,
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

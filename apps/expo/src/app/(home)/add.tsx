import PlatformIcon from "@/src/components/PlatformIcon/platform-icon";
import type { PlatformIconName } from "@/src/components/PlatformIcon/platform-icon.types";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { parseInviteInput } from "@/src/lib/inviteCode";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

/**
 * The "+" sheet: start a new album, or join one from an invite link or code.
 * Both doors into an album live side by side so people don't have to hunt.
 */
export default function AddAlbumSheet() {
    const { colors } = useAppTheme();
    const [input, setInput] = useState("");
    const [touched, setTouched] = useState(false);

    const code = parseInviteInput(input);
    const showError = touched && input.trim().length > 0 && !code;

    const goTo = (href: Parameters<typeof router.push>[0]) => {
        router.dismiss();
        router.push(href);
    };

    const join = (value = code) => {
        if (!value) {
            setTouched(true);
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
            return;
        }
        void Haptics.selectionAsync();
        goTo({ pathname: "/(home)/invite/[code]", params: { code: value } });
    };

    const paste = async () => {
        const text = await Clipboard.getStringAsync();
        setInput(text.trim());
        setTouched(true);
        const pasted = parseInviteInput(text);
        if (pasted) join(pasted);
    };

    return (
        <ScrollView
            style={{ backgroundColor: colors.background }}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets
        >
            <Text style={[styles.heading, { color: colors.text }]}>Add an album</Text>

            <OptionCard
                testID="add-create"
                icon="albumAdd"
                title="Create an album"
                subtitle="A shared space for a trip, party or any group"
                onPress={() => goTo("/(home)/new-album")}
            />

            <View style={styles.dividerRow}>
                <View style={[styles.divider, { backgroundColor: colors.border }]} />
                <Text style={[styles.dividerText, { color: colors.caption }]}>or join one</Text>
                <View style={[styles.divider, { backgroundColor: colors.border }]} />
            </View>

            <View
                style={[
                    styles.inputRow,
                    { backgroundColor: colors.surface, borderColor: showError ? colors.danger : colors.border },
                ]}
            >
                <PlatformIcon name="ticket" size={20} color={colors.caption} />
                <TextInput
                    testID="join-input"
                    value={input}
                    onChangeText={(text) => {
                        setInput(text);
                        if (touched) setTouched(false);
                    }}
                    onSubmitEditing={() => join()}
                    onBlur={() => setTouched(true)}
                    placeholder="Invite link or code"
                    placeholderTextColor={colors.caption}
                    selectionColor={colors.primary}
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="join"
                    accessibilityLabel="Invite link or code"
                    style={[styles.input, { color: colors.text }]}
                />
                {input ? null : (
                    <Pressable
                        testID="join-paste"
                        accessibilityRole="button"
                        accessibilityLabel="Paste invite link"
                        hitSlop={8}
                        onPress={paste}
                        style={({ pressed }) => [
                            styles.pasteButton,
                            { backgroundColor: colors.grey2 },
                            pressed && { opacity: 0.6 },
                        ]}
                    >
                        <PlatformIcon name="paste" size={14} color={colors.text} />
                        <Text style={[styles.pasteText, { color: colors.text }]}>Paste</Text>
                    </Pressable>
                )}
            </View>
            <Text style={[styles.hint, { color: showError ? colors.danger : colors.caption }]}>
                {showError
                    ? "That doesn't look like an invite link or code."
                    : "Ask someone in the album to share its invite link with you."}
            </Text>

            <Pressable
                testID="join-submit"
                accessibilityRole="button"
                accessibilityState={{ disabled: !code }}
                onPress={() => join()}
                style={({ pressed }) => [
                    styles.joinButton,
                    { backgroundColor: code ? colors.primary : colors.grey2 },
                    pressed && code && { opacity: 0.85 },
                ]}
            >
                <Text style={[styles.joinText, { color: code ? "#FFFFFF" : colors.caption }]}>Join album</Text>
            </Pressable>
        </ScrollView>
    );
}

function OptionCard({
    icon,
    title,
    subtitle,
    onPress,
    testID,
}: {
    icon: PlatformIconName;
    title: string;
    subtitle: string;
    onPress: () => void;
    testID?: string;
}) {
    const { colors } = useAppTheme();

    return (
        <Pressable
            testID={testID}
            accessibilityRole="button"
            accessibilityHint={subtitle}
            onPress={() => {
                void Haptics.selectionAsync();
                onPress();
            }}
            style={({ pressed }) => [
                styles.option,
                { backgroundColor: colors.surface, borderColor: colors.border },
                pressed && { opacity: 0.8 },
            ]}
        >
            <View style={[styles.optionIcon, { backgroundColor: colors.primary }]}>
                <PlatformIcon name={icon} size={22} color="#FFFFFF" />
            </View>
            <View style={styles.optionText}>
                <Text style={[styles.optionTitle, { color: colors.text }]}>{title}</Text>
                <Text style={[styles.optionSubtitle, { color: colors.caption }]}>{subtitle}</Text>
            </View>
            <PlatformIcon name="chevronRight" size={14} color={colors.caption} />
        </Pressable>
    );
}

const styles = StyleSheet.create({
    content: {
        padding: 20,
        paddingTop: 28,
        gap: 12,
    },
    heading: {
        fontSize: 24,
        fontWeight: "800",
        letterSpacing: -0.5,
        marginBottom: 4,
    },
    option: {
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
        padding: 14,
        borderRadius: 20,
        borderCurve: "continuous",
        borderWidth: StyleSheet.hairlineWidth,
    },
    optionIcon: {
        width: 44,
        height: 44,
        borderRadius: 14,
        borderCurve: "continuous",
        alignItems: "center",
        justifyContent: "center",
    },
    optionText: {
        flex: 1,
        gap: 2,
    },
    optionTitle: {
        fontSize: 17,
        fontWeight: "600",
    },
    optionSubtitle: {
        fontSize: 14,
    },
    dividerRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        marginVertical: 8,
    },
    divider: {
        flex: 1,
        height: StyleSheet.hairlineWidth,
    },
    dividerText: {
        fontSize: 13,
        fontWeight: "500",
    },
    inputRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        height: 54,
        paddingHorizontal: 16,
        borderRadius: 16,
        borderCurve: "continuous",
        borderWidth: 1,
    },
    input: {
        flex: 1,
        height: "100%",
        fontSize: 16,
    },
    pasteButton: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 999,
    },
    pasteText: {
        fontSize: 14,
        fontWeight: "600",
    },
    hint: {
        fontSize: 13,
        paddingHorizontal: 4,
    },
    joinButton: {
        height: 54,
        borderRadius: 27,
        alignItems: "center",
        justifyContent: "center",
        marginTop: 4,
    },
    joinText: {
        fontSize: 17,
        fontWeight: "600",
    },
});

import { toolbarIcon } from "@/src/components/PlatformIcon/toolbar-icon";
import { AlbumErrorBoundary } from "@/src/components/albums/album-route";
import { errorMessage } from "@/src/components/media-viewer/use-media-actions";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { api } from "@shutterspace/backend/convex/_generated/api";
import type { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import { MAX_CAPTION_LENGTH } from "@shutterspace/backend/types/Media";
import { useMutation, useQuery } from "convex/react";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Alert, StyleSheet, Text, TextInput, View } from "react-native";

export { AlbumErrorBoundary as ErrorBoundary };

/** Opened from the media viewer's ••• → Add/Edit Caption (uploader or Host). */
export default function EditCaptionScreen() {
    const { colors } = useAppTheme();
    const { mediaId } = useLocalSearchParams<{ id: string; mediaId: string }>();
    const details = useQuery(api.mediaDetails.getMediaDetails, { mediaId: mediaId as Id<"media"> });

    return (
        <>
            <Stack.Toolbar placement="left">
                <Stack.Toolbar.Button icon={toolbarIcon("close")} accessibilityLabel="Close" onPress={() => router.back()} />
            </Stack.Toolbar>
            {details === undefined ? (
                <View style={[styles.center, { backgroundColor: colors.background }]}>
                    <ActivityIndicator color={colors.caption} />
                </View>
            ) : details === null || !details.permissions.editCaption ? (
                <View style={[styles.center, { backgroundColor: colors.background }]}>
                    <Text style={[styles.message, { color: colors.caption }]}>
                        Only the uploader or the album’s host can edit this caption.
                    </Text>
                </View>
            ) : (
                <CaptionForm mediaId={details.mediaId} initial={details.caption ?? ""} />
            )}
        </>
    );
}

function CaptionForm({ mediaId, initial }: { mediaId: Id<"media">; initial: string }) {
    const { colors, textInputStyles } = useAppTheme();
    const setCaption = useMutation(api.mediaDetails.setCaption);
    const [text, setText] = useState(initial);
    const [saving, setSaving] = useState(false);
    const changed = text.trim() !== initial.trim();

    const save = async () => {
        setSaving(true);
        try {
            await setCaption({ mediaId, caption: text });
            router.back();
        } catch (error) {
            Alert.alert("Couldn't save caption", errorMessage(error));
            setSaving(false);
        }
    };

    return (
        <>
            <Stack.Toolbar placement="right">
                <Stack.Toolbar.Button
                    icon={toolbarIcon("checkmark")}
                    accessibilityLabel="Save"
                    variant="done"
                    disabled={!changed || saving}
                    onPress={save}
                />
            </Stack.Toolbar>
            <View style={[styles.form, { backgroundColor: colors.background }]}>
                <TextInput
                    testID="caption-input"
                    value={text}
                    onChangeText={setText}
                    placeholder="Write a caption…"
                    placeholderTextColor={colors.caption}
                    multiline
                    autoFocus
                    maxLength={MAX_CAPTION_LENGTH}
                    style={[textInputStyles, styles.input]}
                />
                <Text style={[styles.hint, { color: colors.caption }]}>
                    {initial ? "Clear the text to remove the caption. " : ""}
                    Everyone in the album sees it in place of the date.
                </Text>
            </View>
        </>
    );
}

const styles = StyleSheet.create({
    center: {
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
        padding: 32,
    },
    message: {
        fontSize: 16,
        textAlign: "center",
    },
    form: {
        flex: 1,
        padding: 16,
        gap: 8,
    },
    input: {
        minHeight: 120,
        textAlignVertical: "top",
    },
    hint: {
        fontSize: 13,
    },
});

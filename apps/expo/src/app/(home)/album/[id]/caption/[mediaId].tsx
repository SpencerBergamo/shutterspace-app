import { AlbumErrorBoundary } from "@/src/components/albums/album-route";
import { errorMessage } from "@/src/components/media-viewer/use-media-actions";
import { ModalToolbar } from "@/src/components/toolbars";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { api } from "@shutterspace/backend/convex/_generated/api";
import type { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import { MAX_CAPTION_LENGTH } from "@shutterspace/backend/types/Media";
import { useMutation, useQuery } from "convex/react";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Alert, StyleSheet, Text, TextInput, View } from "react-native";

export { AlbumErrorBoundary as ErrorBoundary };

/** Opened from the media viewer's ••• → Add/Edit Caption (uploader or Host). */
export default function EditCaptionScreen() {
    const { colors } = useAppTheme();
    const { mediaId } = useLocalSearchParams<{ id: string; mediaId: string }>();
    const details = useQuery(api.mediaDetails.getMediaDetails, { mediaId: mediaId as Id<"media"> });
    const editable = !!details && details.permissions.editCaption;

    return (
        <>
            {/* The form adds Save alongside its own Close. */}
            {editable ? null : <ModalToolbar dismiss={CLOSE} />}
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

const CLOSE = { kind: "close", onPress: () => router.back() } as const;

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
            <ModalToolbar
                dismiss={CLOSE}
                confirm={{ label: "Save", disabled: !changed || saving, onPress: () => void save() }}
            />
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

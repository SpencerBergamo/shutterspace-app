import { SHEET_INSET, SheetHeader, SnapSheet } from "@/src/components/sheets";
import { errorMessage } from "@/src/components/media-viewer/use-media-actions";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { api } from "@shutterspace/backend/convex/_generated/api";
import type { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import { MAX_CAPTION_LENGTH } from "@shutterspace/backend/types/Media";
import { useMutation } from "convex/react";
import * as Haptics from "expo-haptics";
import { useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";
import { CommentComposer } from "./comment-composer";

interface CaptionSheetProps {
    /** The media to caption; fixed while the sheet is open (the viewer can't page under it). */
    mediaId: Id<"media"> | undefined;
    /** Its current caption, if any. */
    caption: string | undefined;
    open: boolean;
    onClose: () => void;
}

/**
 * Add or edit a caption (uploader or Host), from the media viewer's ••• menu. The
 * same native sheet and pinned field as comments.
 */
export function CaptionSheet({ mediaId, caption, open, onClose }: CaptionSheetProps) {
    return (
        <SnapSheet open={open && !!mediaId} onClose={onClose} pinnedFooter>
            {/* Mounted only while open, so each opening starts from the saved caption. */}
            {open && mediaId ? <CaptionContent mediaId={mediaId} initial={caption ?? ""} onDone={onClose} /> : null}
        </SnapSheet>
    );
}

function CaptionContent({ mediaId, initial, onDone }: { mediaId: Id<"media">; initial: string; onDone: () => void }) {
    const { colors } = useAppTheme();
    const setCaption = useMutation(api.mediaDetails.setCaption);
    const [text, setText] = useState(initial);
    const [saving, setSaving] = useState(false);
    const changed = text.trim() !== initial.trim();

    const save = async () => {
        if (!changed || saving) return;
        setSaving(true);
        try {
            await setCaption({ mediaId, caption: text });
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            onDone();
        } catch (error) {
            Alert.alert("Couldn't save caption", errorMessage(error));
            setSaving(false);
        }
    };

    return (
        <View style={styles.root}>
            <View style={[styles.header, { borderBottomColor: colors.border }]}>
                <SheetHeader title={initial ? "Edit Caption" : "Add Caption"} />
            </View>
            <View style={styles.body}>
                <Text style={[styles.hint, { color: colors.caption }]}>
                    Everyone in the album sees it in place of the date.
                    {initial ? " Clear the text to remove it." : ""}
                </Text>
            </View>
            <CommentComposer
                testID="caption"
                value={text}
                onChangeText={setText}
                onSend={() => void save()}
                sending={saving}
                canSend={changed}
                placeholder="Write a caption…"
                sendLabel="Save caption"
                sendIcon="checkmark"
                maxLength={MAX_CAPTION_LENGTH}
                autoFocus
            />
        </View>
    );
}

const styles = StyleSheet.create({
    root: {
        flex: 1,
    },
    header: {
        paddingTop: SHEET_INSET,
        paddingHorizontal: SHEET_INSET,
        paddingBottom: 8,
        borderBottomWidth: StyleSheet.hairlineWidth,
    },
    body: {
        flex: 1,
        padding: SHEET_INSET,
    },
    hint: {
        fontSize: 15,
        textAlign: "center",
    },
});

import { toolbarIcon } from "@/src/components/PlatformIcon/toolbar-icon";
import { AlbumDetailsFields, type AlbumDetailsFormData } from "@/src/components/albums/album-details-fields";
import { AlbumErrorBoundary } from "@/src/components/albums/album-route";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { isAlbumReadOnly } from "@/src/lib/albumSort";
import { api } from "@shutterspace/backend/convex/_generated/api";
import type { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import type { Album } from "@shutterspace/backend/types/Album";
import { useMutation, useQuery } from "convex/react";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useNavigation, usePreventRemove } from "expo-router/react-navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { ActivityIndicator, Alert, Keyboard, ScrollView, Text, View } from "react-native";

export { AlbumErrorBoundary as ErrorBoundary };

/** Opened from the album's ••• → Edit Album. */
export default function EditAlbumScreen() {
    const { colors } = useAppTheme();
    const { id } = useLocalSearchParams<{ id: string }>();
    const albumId = id as Id<"albums">;
    const album = useQuery(api.albums.queryAlbum, { albumId });
    const role = useQuery(api.albumMembers.getMembership, { albumId });

    if (album === undefined || role === undefined) {
        return (
            <>
                <CloseButton />
                <View style={{ flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: colors.background }}>
                    <ActivityIndicator color={colors.caption} />
                </View>
            </>
        );
    }

    if (album === null) {
        return (
            <>
                <CloseButton />
                <View style={{ flex: 1, justifyContent: "center", padding: 32, backgroundColor: colors.background }}>
                    <Text selectable style={{ color: colors.caption, fontSize: 16, textAlign: "center" }}>
                        Album not found or you do not have access.
                    </Text>
                </View>
            </>
        );
    }

    return <EditAlbumForm album={album} canManage={role === "host" || role === "moderator"} />;
}

function CloseButton() {
    return (
        <Stack.Toolbar placement="left">
            <Stack.Toolbar.Button icon={toolbarIcon("close")} accessibilityLabel="Close" onPress={() => router.back()} />
        </Stack.Toolbar>
    );
}

function formValues(album: Album): AlbumDetailsFormData {
    return {
        title: album.title,
        description: album.description ?? "",
        openInvites: album.openInvites,
    };
}

function EditAlbumForm({ album, canManage }: { album: Album; canManage: boolean }) {
    const { colors } = useAppTheme();
    const navigation = useNavigation();
    const updateAlbum = useMutation(api.albums.updateAlbum);
    const [isSaving, setIsSaving] = useState(false);

    const archived = isAlbumReadOnly(album);
    const readOnly = !canManage || archived;

    const {
        control,
        handleSubmit,
        reset,
        formState: { errors, isValid, isDirty, dirtyFields },
    } = useForm<AlbumDetailsFormData>({
        mode: "onChange",
        defaultValues: formValues(album),
    });

    // Follow live changes (e.g. another host's edit) until the user starts editing.
    useEffect(() => {
        if (!isDirty) reset(formValues(album));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [album.title, album.description, album.openInvites]);

    usePreventRemove(isDirty && !isSaving, ({ data }) => {
        Keyboard.dismiss();
        Alert.alert("Discard Changes?", "Your changes to this album haven't been saved.", [
            { text: "Keep Editing", style: "cancel" },
            { text: "Discard", style: "destructive", onPress: () => navigation.dispatch(data.action) },
        ]);
    });

    const onSave = async (data: AlbumDetailsFormData) => {
        setIsSaving(true);
        try {
            // Only send what changed, so concurrent edits to other fields aren't overwritten.
            await updateAlbum({
                albumId: album._id,
                title: dirtyFields.title ? data.title.trim() : undefined,
                description: dirtyFields.description ? data.description.trim() : undefined,
                openInvites: dirtyFields.openInvites ? data.openInvites : undefined,
            });
            reset(data);
            router.back();
        } catch (error) {
            console.error("Failed to update album:", error);
            Alert.alert("Couldn't Save Changes", error instanceof Error ? error.message : "Please try again.");
            setIsSaving(false);
        }
    };

    return (
        <>
            <Stack.Screen options={{ gestureEnabled: !isDirty }} />
            <CloseButton />
            {readOnly ? null : (
                <Stack.Toolbar placement="right">
                    <Stack.Toolbar.Button
                        icon={toolbarIcon("checkmark")}
                        accessibilityLabel="Save"
                        variant="done"
                        disabled={!isDirty || !isValid || isSaving}
                        onPress={handleSubmit(onSave)}
                    />
                </Stack.Toolbar>
            )}

            <ScrollView
                contentInsetAdjustmentBehavior="automatic"
                keyboardShouldPersistTaps="handled"
                style={{ flex: 1, backgroundColor: colors.background }}
                contentContainerStyle={{ padding: 16 }}
            >
                {readOnly ? (
                    <Text testID="album-read-only-notice" style={{ color: colors.caption, fontSize: 14, marginBottom: 16 }}>
                        {archived
                            ? "This album is archived, so its details can't be changed."
                            : "Only the album's host and moderators can change these details."}
                    </Text>
                ) : null}
                <AlbumDetailsFields control={control} errors={errors} readOnly={readOnly} />
            </ScrollView>
        </>
    );
}

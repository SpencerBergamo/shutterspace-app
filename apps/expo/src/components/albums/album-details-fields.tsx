import { TextInputStyles } from "@/src/constants/styles";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { validateAlbumTitle, validateDescription } from "@/src/utils/validators";
import { useRef } from "react";
import { Controller, type Control, type FieldErrors } from "react-hook-form";
import { Switch, Text, TextInput, View } from "react-native";

/** The album fields a host sets when creating an album and can change later. */
export type AlbumDetailsFormData = {
    title: string;
    description: string;
    openInvites: boolean;
};

interface AlbumDetailsFieldsProps {
    control: Control<AlbumDetailsFormData>;
    errors: FieldErrors<AlbumDetailsFormData>;
    /** Focus the title when the screen opens (creating a new album). */
    autoFocusTitle?: boolean;
    /** Show the values without letting them change (members, archived albums). */
    readOnly?: boolean;
}

/** Title, description and open-invites inputs, shared by New Album and Edit Album. */
export function AlbumDetailsFields({ control, errors, autoFocusTitle = false, readOnly = false }: AlbumDetailsFieldsProps) {
    const { colors } = useAppTheme();
    const descriptionInputRef = useRef<TextInput>(null);

    const inputStyle = {
        backgroundColor: colors.surface,
        borderColor: colors.border,
        color: readOnly ? colors.caption : colors.text,
        borderCurve: "continuous" as const,
    };

    return (
        <>
            <Controller
                control={control}
                name="title"
                rules={{
                    required: "Don't forget to title your album!",
                    validate: (value) => validateAlbumTitle(value) ?? true,
                }}
                render={({ field: { onChange, onBlur, value } }) => (
                    <TextInput
                        testID="album-title-input"
                        autoFocus={autoFocusTitle && !readOnly}
                        editable={!readOnly}
                        value={value}
                        placeholder="Title"
                        placeholderTextColor={colors.caption}
                        maxLength={30}
                        autoCapitalize="sentences"
                        autoCorrect
                        returnKeyType="next"
                        selectionColor={colors.primary}
                        accessibilityLabel="Album title"
                        onChangeText={onChange}
                        onBlur={onBlur}
                        onSubmitEditing={() => descriptionInputRef.current?.focus()}
                        style={[TextInputStyles, inputStyle]}
                    />
                )}
            />
            <FieldError message={errors.title?.message} />

            <Controller
                control={control}
                name="description"
                rules={{
                    validate: (value) => validateDescription(value) ?? true,
                }}
                render={({ field: { onChange, onBlur, value } }) => (
                    <TextInput
                        ref={descriptionInputRef}
                        testID="album-description-input"
                        editable={!readOnly}
                        value={value}
                        placeholder="Description (optional)"
                        placeholderTextColor={colors.caption}
                        maxLength={300}
                        multiline
                        textAlignVertical="top"
                        autoCapitalize="sentences"
                        returnKeyType="done"
                        selectionColor={colors.primary}
                        accessibilityLabel="Album description"
                        onChangeText={onChange}
                        onBlur={onBlur}
                        style={[TextInputStyles, inputStyle, { minHeight: 100 }]}
                    />
                )}
            />
            <FieldError message={errors.description?.message} />

            <Controller
                control={control}
                name="openInvites"
                render={({ field: { onChange, value } }) => (
                    <View
                        style={{
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 12,
                            paddingVertical: 8,
                            paddingHorizontal: 4,
                        }}
                    >
                        <View style={{ flex: 1, gap: 4 }}>
                            <Text style={{ color: colors.text, fontSize: 16, fontWeight: "500" }}>Open invites</Text>
                            <Text style={{ color: colors.caption, fontSize: 13 }}>
                                Anyone with a link can join without approval
                            </Text>
                        </View>
                        <Switch
                            testID="album-open-invites-switch"
                            accessibilityLabel="Open invites"
                            value={value}
                            disabled={readOnly}
                            onValueChange={onChange}
                            trackColor={{ false: colors.grey2, true: colors.primary }}
                        />
                    </View>
                )}
            />
        </>
    );
}

function FieldError({ message }: { message?: string }) {
    const { colors } = useAppTheme();

    return (
        <View style={{ height: 21, justifyContent: "center", paddingHorizontal: 8 }}>
            {message ? (
                <Text selectable style={{ color: colors.danger }}>
                    {message}
                </Text>
            ) : null}
        </View>
    );
}

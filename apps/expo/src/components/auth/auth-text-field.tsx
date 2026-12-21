import { useAppTheme } from "@/src/context/AppThemeContext";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useState, type Ref } from "react";
import { Pressable, Text, TextInput, View, type TextInputProps } from "react-native";

type AuthTextFieldProps = TextInputProps & {
    ref?: Ref<TextInput>;
    label: string;
    error?: string;
    /** Adds a show/hide toggle and starts the field obscured. */
    secret?: boolean;
};

export function AuthTextField({ ref, label, error, secret, style, ...inputProps }: AuthTextFieldProps) {
    const { colors } = useAppTheme();
    const [revealed, setRevealed] = useState(false);
    const [focused, setFocused] = useState(false);

    return (
        <View style={{ gap: 6 }}>
            <Text style={{ fontSize: 14, fontWeight: "600", color: colors.text }}>{label}</Text>
            <View style={{ justifyContent: "center" }}>
                <TextInput
                    ref={ref}
                    accessibilityLabel={label}
                    placeholderTextColor={colors.caption}
                    autoCapitalize="none"
                    autoCorrect={false}
                    spellCheck={false}
                    secureTextEntry={secret && !revealed}
                    {...inputProps}
                    onFocus={(e) => { setFocused(true); inputProps.onFocus?.(e); }}
                    onBlur={(e) => { setFocused(false); inputProps.onBlur?.(e); }}
                    style={[
                        {
                            height: 50,
                            borderWidth: focused ? 2 : 1,
                            borderRadius: 14,
                            borderCurve: "continuous",
                            // Keep text from shifting when the focus border thickens.
                            paddingHorizontal: focused ? 15 : 16,
                            paddingRight: secret ? 48 : focused ? 15 : 16,
                            fontSize: 17,
                            color: colors.text,
                            backgroundColor: colors.surface,
                            borderColor: error ? colors.danger : focused ? colors.primary : colors.border,
                        },
                        style,
                    ]}
                />
                {secret && (
                    <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={revealed ? "Hide password" : "Show password"}
                        onPress={() => setRevealed((r) => !r)}
                        hitSlop={8}
                        style={{ position: "absolute", right: 14 }}
                    >
                        <Ionicons name={revealed ? "eye-outline" : "eye-off-outline"} size={20} color={colors.caption} />
                    </Pressable>
                )}
            </View>
            <Text selectable style={{ minHeight: 18, fontSize: 13, color: colors.danger }}>{error ?? ""}</Text>
        </View>
    );
}

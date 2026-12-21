import { ActivityIndicator, Pressable, Text, View, type ColorValue } from "react-native";

export const AUTH_BUTTON_HEIGHT = 50;

type AuthButtonProps = {
    label: string;
    onPress?: () => void;
    background: ColorValue;
    foreground: string;
    icon?: React.ReactNode;
    loading?: boolean;
    disabled?: boolean;
    bordered?: ColorValue;
};

/** Full-width, 50pt auth action. Shows a spinner in place of the icon while loading. */
export function AuthButton({ label, onPress, background, foreground, icon, loading, disabled, bordered }: AuthButtonProps) {
    const inactive = disabled || loading;
    const hasSlot = !!icon || !!loading;
    return (
        <Pressable
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{ disabled: !!inactive, busy: !!loading }}
            disabled={inactive}
            onPress={onPress}
            style={({ pressed }) => ({
                height: AUTH_BUTTON_HEIGHT,
                borderRadius: 14,
                borderCurve: "continuous",
                backgroundColor: background,
                borderWidth: bordered ? 1 : 0,
                borderColor: bordered,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: 10,
                opacity: pressed ? 0.75 : disabled ? 0.5 : 1,
            })}
        >
            {hasSlot && (
                <View style={{ width: 20, height: 20, alignItems: "center", justifyContent: "center" }}>
                    {loading ? <ActivityIndicator size="small" color={foreground} /> : icon}
                </View>
            )}
            <Text style={{ fontSize: 17, fontWeight: "600", color: foreground }}>{label}</Text>
            {/* Balances the icon so the label stays optically centered. */}
            {hasSlot && <View style={{ width: 20 }} />}
        </Pressable>
    );
}

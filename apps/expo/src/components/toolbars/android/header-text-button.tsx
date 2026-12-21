import { Text, TextButton } from "@expo/ui/jetpack-compose";
import type { ColorValue } from "react-native";

/**
 * A Material text button for the top app bar ("Save", "Create", "Discard").
 *
 * Android's `Stack.Toolbar.Button` needs an icon and draws nothing for a label,
 * so text actions use this instead. It goes straight inside a
 * `<Stack.Toolbar placement="left" | "right">`: on Android expo-router renders
 * those items in a Compose `Host` + `Row`, so this needs no `Host` of its own.
 */
export function HeaderTextButton({
    label,
    onPress,
    color,
    disabled = false,
}: {
    label: string;
    onPress: () => void;
    color: ColorValue;
    disabled?: boolean;
}) {
    return (
        <TextButton onClick={onPress} enabled={!disabled} colors={{ contentColor: color }}>
            <Text>{label}</Text>
        </TextButton>
    );
}

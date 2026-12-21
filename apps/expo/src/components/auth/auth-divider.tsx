import { useAppTheme } from "@/src/context/AppThemeContext";
import { Text, View } from "react-native";

export function AuthDivider({ label = "or" }: { label?: string }) {
    const { colors } = useAppTheme();
    return (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 4 }}>
            <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
            <Text style={{ color: colors.caption, fontSize: 14 }}>{label}</Text>
            <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
        </View>
    );
}

import { useAppTheme } from "@/src/context/AppThemeContext";
import { StyleSheet, Text, View } from "react-native";

interface AlbumSectionHeadingProps {
    title: string;
    count: number;
}

/** "All albums 12" above the grid; sort and view live in the header menu. */
export function AlbumSectionHeading({ title, count }: AlbumSectionHeadingProps) {
    const { colors } = useAppTheme();

    return (
        <View style={styles.heading}>
            <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
                {title}
            </Text>
            <Text style={[styles.count, { color: colors.caption }]}>{count}</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    heading: {
        flexDirection: "row",
        alignItems: "baseline",
        gap: 6,
        marginBottom: 12,
    },
    title: {
        fontSize: 20,
        fontWeight: "700",
        letterSpacing: -0.3,
    },
    count: {
        fontSize: 15,
        fontWeight: "600",
        fontVariant: ["tabular-nums"],
    },
});

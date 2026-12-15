import PlatformIcon from "@/src/components/PlatformIcon/platform-icon";
import type { PlatformIconName } from "@/src/components/PlatformIcon/platform-icon.types";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { Pressable, StyleSheet, Text, View } from "react-native";

type AlbumsEmptyStateProps =
    | { variant?: "default"; onCreate?: () => void; onJoin?: () => void }
    | { variant: "search"; query: string };

export function AlbumsEmptyState(props: AlbumsEmptyStateProps) {
    const { colors } = useAppTheme();

    if (props.variant === "search") {
        return (
            <View style={styles.container}>
                <View style={[styles.iconCircle, { backgroundColor: colors.grey2 }]}>
                    <PlatformIcon name="magnifier" size={36} color={colors.caption} />
                </View>
                <View style={styles.copy}>
                    <Text style={[styles.title, { color: colors.text }]}>No Results</Text>
                    <Text style={[styles.body, { color: colors.caption }]}>
                        {`No albums match "${props.query}". Try a word from the title, description or place.`}
                    </Text>
                </View>
            </View>
        );
    }

    const { onCreate, onJoin } = props;

    return (
        <View style={styles.container}>
            <View style={[styles.iconCircle, { backgroundColor: colors.primary + "22" }]}>
                <PlatformIcon name="gallery" size={44} color={colors.primary} />
            </View>
            <View style={styles.copy}>
                <Text style={[styles.title, { color: colors.text }]}>Your albums live here</Text>
                <Text style={[styles.body, { color: colors.caption }]}>
                    Start one for a trip, party or wedding and invite everyone to add their shots, or join an album with
                    an invite link.
                </Text>
            </View>

            {onCreate || onJoin ? (
                <View style={styles.actions}>
                    {onCreate ? (
                        <EmptyStateButton icon="albumAdd" label="Create an album" onPress={onCreate} primary />
                    ) : null}
                    {onJoin ? <EmptyStateButton icon="ticket" label="Join with a code" onPress={onJoin} /> : null}
                </View>
            ) : null}
        </View>
    );
}

function EmptyStateButton({
    icon,
    label,
    onPress,
    primary = false,
}: {
    icon: PlatformIconName;
    label: string;
    onPress: () => void;
    primary?: boolean;
}) {
    const { colors } = useAppTheme();
    const foreground = primary ? "#FFFFFF" : colors.text;

    return (
        <Pressable
            accessibilityRole="button"
            onPress={onPress}
            style={({ pressed }) => [
                styles.button,
                { backgroundColor: primary ? colors.primary : colors.grey2 },
                pressed && { opacity: 0.8 },
            ]}
        >
            <PlatformIcon name={icon} size={20} color={foreground} />
            <Text style={[styles.buttonText, { color: foreground }]}>{label}</Text>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
        paddingHorizontal: 24,
        paddingVertical: 48,
        gap: 24,
    },
    iconCircle: {
        width: 96,
        height: 96,
        borderRadius: 48,
        alignItems: "center",
        justifyContent: "center",
    },
    copy: {
        alignItems: "center",
        gap: 8,
    },
    title: {
        fontSize: 24,
        fontWeight: "700",
        textAlign: "center",
        letterSpacing: -0.4,
    },
    body: {
        fontSize: 16,
        lineHeight: 23,
        textAlign: "center",
    },
    actions: {
        alignSelf: "stretch",
        gap: 10,
    },
    button: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 10,
        height: 54,
        borderRadius: 27,
        borderCurve: "continuous",
    },
    buttonText: {
        fontSize: 17,
        fontWeight: "600",
    },
});

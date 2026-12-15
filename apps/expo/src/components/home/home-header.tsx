import Avatar from "@/src/components/Avatar";
import { useAppTheme } from "@/src/context/AppThemeContext";
import type { Doc } from "@shutterspace/backend/convex/_generated/dataModel";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

type HomeProfile = Pick<Doc<"profiles">, "nickname" | "avatarKey" | "ssoAvatarUrl">;

interface HomeHeaderProps {
    profile: HomeProfile | null | undefined;
    /** e.g. "2 albums active today". */
    subtitle?: string;
}

export function greetingFor(date: Date): string {
    const hour = date.getHours();
    if (hour < 5) return "Up late";
    if (hour < 12) return "Good morning";
    if (hour < 17) return "Good afternoon";
    return "Good evening";
}

/** Big "Albums" title with a greeting, and the avatar that opens profile & settings. */
export function HomeHeader({ profile, subtitle }: HomeHeaderProps) {
    const { colors } = useAppTheme();
    const firstName = profile?.nickname?.trim().split(/\s+/)[0];
    const greeting = greetingFor(new Date());

    return (
        <View style={styles.container}>
            <View style={styles.titles}>
                <Text style={[styles.greeting, { color: colors.caption }]} numberOfLines={1}>
                    {firstName ? `${greeting}, ${firstName}` : greeting}
                </Text>
                <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
                    Albums
                </Text>
                {subtitle ? (
                    <Text style={[styles.subtitle, { color: colors.primary }]} numberOfLines={1}>
                        {subtitle}
                    </Text>
                ) : null}
            </View>

            <Pressable
                testID="open-settings"
                accessibilityRole="button"
                accessibilityLabel="Profile and settings"
                hitSlop={8}
                onPress={() => {
                    void Haptics.selectionAsync();
                    router.push("/(home)/settings");
                }}
                style={({ pressed }) => [
                    styles.avatarRing,
                    { borderColor: colors.primary },
                    pressed && { opacity: 0.7 },
                ]}
            >
                {/* Avatar is itself touchable; let the ring own the press. */}
                <View pointerEvents="none">
                    <Avatar
                        nickname={profile?.nickname ?? "?"}
                        avatarKey={profile?.avatarKey}
                        ssoAvatarUrl={profile?.ssoAvatarUrl}
                        size={40}
                    />
                </View>
            </Pressable>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flexDirection: "row",
        alignItems: "flex-end",
        justifyContent: "space-between",
        gap: 16,
        paddingTop: 8,
        marginBottom: 20,
    },
    titles: {
        flex: 1,
        gap: 2,
    },
    greeting: {
        fontSize: 15,
        fontWeight: "500",
    },
    title: {
        fontSize: 38,
        fontWeight: "800",
        letterSpacing: -1,
    },
    subtitle: {
        fontSize: 14,
        fontWeight: "600",
    },
    avatarRing: {
        padding: 2,
        borderRadius: 999,
        borderWidth: 2,
        marginBottom: 6,
    },
});

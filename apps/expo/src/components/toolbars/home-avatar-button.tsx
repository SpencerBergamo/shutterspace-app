import Avatar from "@/src/components/Avatar";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { Pressable, View } from "react-native";
import type { HomeProfile } from "./home-toolbars.types";

const AVATAR_SIZE = 32;

/** The home header's leading item: the viewer's avatar, opening profile & settings. Goes in a `Stack.Toolbar.View`. */
export function HomeAvatarButton({ profile }: { profile: HomeProfile | null | undefined }) {
    return (
        <Pressable
            testID="open-settings"
            accessibilityRole="button"
            accessibilityLabel="Profile and settings"
            hitSlop={8}
            onPress={() => {
                void Haptics.selectionAsync();
                router.push("/(home)/settings");
            }}
            style={({ pressed }) => [{ width: AVATAR_SIZE, height: AVATAR_SIZE }, pressed && { opacity: 0.7 }]}
        >
            {/* Avatar is itself touchable; let the Pressable own the press. */}
            <View pointerEvents="none">
                <Avatar
                    nickname={profile?.nickname ?? "?"}
                    avatarKey={profile?.avatarKey}
                    ssoAvatarUrl={profile?.ssoAvatarUrl}
                    size={AVATAR_SIZE}
                />
            </View>
        </Pressable>
    );
}

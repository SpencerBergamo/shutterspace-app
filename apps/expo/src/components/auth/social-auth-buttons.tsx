import { useAppTheme } from "@/src/context/AppThemeContext";
import { useSocialAuth } from "@/src/hooks/use-social-auth";
import { Image } from "react-native";
import { AuthButton } from "./auth-button";

/** Google (all platforms) and Apple (iOS) sign-in buttons, sharing one busy state. */
export function SocialAuthButtons() {
    const { isDark, colors } = useAppTheme();
    const { busy, signInWithApple, signInWithGoogle } = useSocialAuth();

    return (
        <>
            {process.env.EXPO_OS === "ios" && (
                <AuthButton
                    label="Continue with Apple"
                    onPress={signInWithApple}
                    loading={busy === "apple"}
                    disabled={busy !== null && busy !== "apple"}
                    background={isDark ? "#FFFFFF" : "#000000"}
                    foreground={isDark ? "#000000" : "#FFFFFF"}
                    icon={
                        <Image
                            source={require("@/assets/images/apple-logo.png")}
                            style={{ width: 18, height: 18, tintColor: isDark ? "#000000" : "#FFFFFF" }}
                            resizeMode="contain"
                        />
                    }
                />
            )}
            <AuthButton
                label="Continue with Google"
                onPress={signInWithGoogle}
                loading={busy === "google"}
                disabled={busy !== null && busy !== "google"}
                background={colors.surface}
                foreground={colors.text}
                bordered={colors.border}
                icon={
                    <Image
                        source={require("@/assets/images/google-logo.png")}
                        style={{ width: 18, height: 18 }}
                        resizeMode="contain"
                    />
                }
            />
        </>
    );
}

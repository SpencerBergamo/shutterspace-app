import { useAppTheme } from "@/src/context/AppThemeContext";
import { useAuthPresentsAsSheet, useIsTablet } from "@/src/hooks/use-is-tablet";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { Pressable, Text, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AuthDivider } from "./auth-divider";
import { EmailAuthForm, type EmailAuthMode } from "./email-auth-form";
import { SocialAuthButtons } from "./social-auth-buttons";

const LEGAL = {
    terms: "https://shutterspace.app/terms",
    privacy: "https://shutterspace.app/privacy",
};

const COPY: Record<EmailAuthMode, { title: string; subtitle: string; switchPrompt: string; switchAction: string }> = {
    "sign-in": {
        title: "Welcome back",
        subtitle: "Sign in to see your albums.",
        switchPrompt: "New to Shutterspace?",
        switchAction: "Create an account",
    },
    "sign-up": {
        title: "Create your account",
        subtitle: "Start an album and invite the people who were there.",
        switchPrompt: "Already have an account?",
        switchAction: "Sign in",
    },
};

/** Column width for the form: comfortable on phones, readable inside an iPad form sheet. */
const FORM_MAX_WIDTH = 440;

export function AuthScreen({ mode }: { mode: EmailAuthMode }) {
    const { colors } = useAppTheme();
    const { isTablet } = useIsTablet();
    const insets = useSafeAreaInsets();
    const asSheet = useAuthPresentsAsSheet();
    const copy = COPY[mode];

    return (
        <KeyboardAwareScrollView
            style={{ flex: 1, backgroundColor: colors.background }}
            contentContainerStyle={{
                flexGrow: 1,
                alignItems: "center",
                // Center the column vertically on Android tablets, where there is no sheet.
                justifyContent: isTablet ? "center" : "flex-start",
                paddingHorizontal: 20,
                paddingTop: asSheet ? 32 : isTablet ? 32 : 8,
                // The sheet sits above the home indicator, so it needs no bottom inset.
                paddingBottom: asSheet ? 20 : insets.bottom + 24,
            }}
            contentInsetAdjustmentBehavior="automatic"
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            showsVerticalScrollIndicator={false}
            bottomOffset={24}
        >
            {asSheet && (
                <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Close"
                    hitSlop={8}
                    onPress={() => router.back()}
                    style={({ pressed }) => ({
                        position: "absolute",
                        top: 16,
                        right: 16,
                        width: 32,
                        height: 32,
                        borderRadius: 16,
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor: colors.grey2,
                        opacity: pressed ? 0.6 : 1,
                    })}
                >
                    <Ionicons name="close" size={20} color={colors.text} />
                </Pressable>
            )}
            <View style={{ width: "100%", maxWidth: FORM_MAX_WIDTH, gap: asSheet ? 20 : 24 }}>
                <View style={{ gap: 6, paddingRight: asSheet ? 40 : 0 }}>
                    <Text accessibilityRole="header" style={{ fontSize: 30, fontWeight: "700", letterSpacing: -0.4, color: colors.text }}>
                        {copy.title}
                    </Text>
                    <Text style={{ fontSize: 17, lineHeight: 23, color: colors.caption }}>{copy.subtitle}</Text>
                </View>

                <EmailAuthForm mode={mode} />

                <AuthDivider />

                <View style={{ gap: 12 }}>
                    <SocialAuthButtons />
                </View>

                <View style={{ flexDirection: "row", justifyContent: "center", alignItems: "center", flexWrap: "wrap" }}>
                    <Text style={{ fontSize: 15, color: colors.caption }}>{copy.switchPrompt} </Text>
                    <Pressable
                        accessibilityRole="link"
                        hitSlop={10}
                        onPress={() => router.replace(mode === "sign-in" ? "/sign-up" : "/sign-in")}
                    >
                        <Text style={{ fontSize: 15, color: colors.primary, fontWeight: "600" }}>{copy.switchAction}</Text>
                    </Pressable>
                </View>

                {mode === "sign-up" && (
                    <Text style={{ textAlign: "center", fontSize: 13, lineHeight: 19, color: colors.caption }}>
                        By continuing, you agree to our{" "}
                        <Text accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync(LEGAL.terms)} style={{ color: colors.text, fontWeight: "600" }}>
                            Terms of Service
                        </Text>
                        {" "}and{" "}
                        <Text accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync(LEGAL.privacy)} style={{ color: colors.text, fontWeight: "600" }}>
                            Privacy Policy
                        </Text>
                        .
                    </Text>
                )}
            </View>
        </KeyboardAwareScrollView>
    );
}

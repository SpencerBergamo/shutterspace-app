import { AuthButton } from "@/src/components/auth/auth-button";
import { FEATURES, FeaturePrint, FeaturePrintFan, type Feature } from "@/src/components/auth/feature-prints";
import { SocialAuthButtons } from "@/src/components/auth/social-auth-buttons";
import PlatformIcon from "@/src/components/PlatformIcon/platform-icon";
import { ASSETS } from "@/src/constants/assets";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { useIsTablet } from "@/src/hooks/use-is-tablet";
import { Link, router } from "expo-router";
import { Image, Pressable, ScrollView, Text, View } from "react-native";
import Animated, { interpolate, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, type SharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const TAGLINE = "Shared albums for the moments you were all there for.";

export default function Welcome() {
    const { isTablet, isLandscape } = useIsTablet();
    if (!isTablet) return <PhoneWelcome />;
    return isLandscape ? <TabletLandscapeWelcome /> : <TabletPortraitWelcome />;
}

/* ---------- Shared pieces ---------- */

function Brand({ size = "large" }: { size?: "large" | "small" }) {
    const { colors } = useAppTheme();
    const large = size === "large";
    return (
        <View style={{ alignItems: "center", gap: large ? 12 : 8 }}>
            <Image source={ASSETS.logo} style={{ width: large ? 72 : 52, height: large ? 63 : 45 }} resizeMode="contain" />
            <Text accessibilityRole="header" style={{ fontFamily: "SansitaOne", fontSize: large ? 40 : 30, color: colors.text }}>
                Shutterspace
            </Text>
            <Text style={{ fontSize: large ? 18 : 16, lineHeight: large ? 25 : 22, color: colors.caption, textAlign: "center", maxWidth: 340 }}>
                {TAGLINE}
            </Text>
        </View>
    );
}

function AuthActions() {
    const { colors } = useAppTheme();
    return (
        <View style={{ gap: 12 }}>
            <SocialAuthButtons />
            <AuthButton
                label="Continue with email"
                onPress={() => router.push("/sign-up")}
                background={colors.primary}
                foreground="#FFFFFF"
                icon={<PlatformIcon name="mail" size={18} color="#FFFFFF" />}
            />
            <View style={{ flexDirection: "row", justifyContent: "center", alignItems: "center", paddingTop: 8 }}>
                <Text style={{ fontSize: 15, color: colors.caption }}>Already have an account? </Text>
                <Link href="/sign-in" asChild>
                    <Pressable accessibilityRole="link" hitSlop={10}>
                        <Text style={{ fontSize: 15, fontWeight: "600", color: colors.primary }}>Sign in</Text>
                    </Pressable>
                </Link>
            </View>
        </View>
    );
}

/** Feature row with a swatch that matches its print's color. */
function FeatureItem({ feature, compact }: { feature: Feature; compact?: boolean }) {
    const { colors } = useAppTheme();
    return (
        <View style={{ flexDirection: compact ? "column" : "row", gap: compact ? 8 : 14, flex: compact ? 1 : undefined }}>
            <View style={{ width: 12, height: 12, marginTop: compact ? 0 : 5, borderRadius: 3, backgroundColor: colors[feature.tone] }} />
            <View style={{ flex: compact ? undefined : 1, gap: 4 }}>
                <Text style={{ fontSize: 17, fontWeight: "700", color: colors.text }}>{feature.title}</Text>
                <Text style={{ fontSize: 15, lineHeight: 21, color: colors.caption }}>{feature.description}</Text>
            </View>
        </View>
    );
}

/* ---------- Phone ---------- */

function PhoneWelcome() {
    const { colors } = useAppTheme();
    const insets = useSafeAreaInsets();
    const scrollX = useSharedValue(0);
    const onScroll = useAnimatedScrollHandler((e) => {
        scrollX.value = e.contentOffset.x / Math.max(1, e.layoutMeasurement.width);
    });

    return (
        <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: insets.top, paddingBottom: insets.bottom + 8 }}>
            <Animated.ScrollView
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                onScroll={onScroll}
                scrollEventThrottle={16}
                style={{ flex: 1 }}
            >
                {FEATURES.map((feature, i) => (
                    <PhoneSlide key={feature.title} feature={feature} index={i} />
                ))}
            </Animated.ScrollView>

            <PageDots progress={scrollX} />

            <View style={{ paddingHorizontal: 20, paddingTop: 24 }}>
                <AuthActions />
            </View>
        </View>
    );
}

function PhoneSlide({ feature, index }: { feature: Feature; index: number }) {
    const { colors } = useAppTheme();
    const { width } = useIsTablet();
    return (
        <View style={{ width, flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 32, gap: 28 }}>
            <View style={{ transform: [{ rotate: `${[-4, 3, -2][index] ?? 0}deg` }] }}>
                <FeaturePrint feature={feature} width={Math.min(200, width * 0.5)} />
            </View>
            <View style={{ gap: 8, alignItems: "center" }}>
                <Text style={{ fontSize: 26, fontWeight: "700", letterSpacing: -0.3, color: colors.text, textAlign: "center" }}>
                    {feature.title}
                </Text>
                <Text style={{ fontSize: 17, lineHeight: 24, color: colors.caption, textAlign: "center", maxWidth: 340 }}>
                    {feature.description}
                </Text>
            </View>
        </View>
    );
}

function PageDots({ progress }: { progress: SharedValue<number> }) {
    return (
        <View
            accessible
            accessibilityLabel={`${FEATURES.length} pages`}
            style={{ flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 6, paddingTop: 16 }}
        >
            {FEATURES.map((_, i) => (
                <Dot key={i} index={i} progress={progress} />
            ))}
        </View>
    );
}

function Dot({ index, progress }: { index: number; progress: SharedValue<number> }) {
    const { colors } = useAppTheme();
    const active = colors.primary;
    const idle = colors.grey2;
    const style = useAnimatedStyle(() => {
        const t = interpolate(progress.value, [index - 1, index, index + 1], [0, 1, 0], "clamp");
        return { width: 8 + t * 14, backgroundColor: t > 0.5 ? active : idle };
    });
    return <Animated.View style={[{ height: 8, borderRadius: 4 }, style]} />;
}

/* ---------- Tablet ---------- */

function TabletLandscapeWelcome() {
    const { colors } = useAppTheme();
    const insets = useSafeAreaInsets();
    const { height } = useIsTablet();

    return (
        <View style={{ flex: 1, flexDirection: "row", backgroundColor: colors.background }}>
            <ScrollView
                style={{ flex: 11, backgroundColor: colors.surface }}
                contentContainerStyle={{
                    flexGrow: 1,
                    justifyContent: "center",
                    alignItems: "center",
                    gap: 40,
                    paddingTop: insets.top + 32,
                    paddingBottom: insets.bottom + 32,
                    paddingHorizontal: 48,
                }}
                showsVerticalScrollIndicator={false}
            >
                <FeaturePrintFan printWidth={Math.min(220, height * 0.25)} />
                <View style={{ gap: 22, width: "100%", maxWidth: 440 }}>
                    {FEATURES.map((f) => <FeatureItem key={f.title} feature={f} />)}
                </View>
            </ScrollView>

            <ScrollView
                style={{ flex: 9 }}
                contentContainerStyle={{
                    flexGrow: 1,
                    justifyContent: "center",
                    alignItems: "center",
                    paddingTop: insets.top + 32,
                    paddingBottom: insets.bottom + 32,
                    paddingHorizontal: 40,
                }}
                showsVerticalScrollIndicator={false}
            >
                <View style={{ width: "100%", maxWidth: 400, gap: 40 }}>
                    <Brand />
                    <AuthActions />
                </View>
            </ScrollView>
        </View>
    );
}

function TabletPortraitWelcome() {
    const { colors } = useAppTheme();
    const insets = useSafeAreaInsets();
    const { width } = useIsTablet();

    return (
        <ScrollView
            style={{ flex: 1, backgroundColor: colors.background }}
            contentContainerStyle={{
                flexGrow: 1,
                justifyContent: "center",
                alignItems: "center",
                gap: 44,
                paddingTop: insets.top + 40,
                paddingBottom: insets.bottom + 32,
                paddingHorizontal: 48,
            }}
            showsVerticalScrollIndicator={false}
        >
            <FeaturePrintFan printWidth={Math.min(220, width * 0.24)} />
            <Brand />
            <View style={{ flexDirection: "row", gap: 28, width: "100%", maxWidth: 680 }}>
                {FEATURES.map((f) => <FeatureItem key={f.title} feature={f} compact />)}
            </View>
            <View style={{ width: "100%", maxWidth: 420 }}>
                <AuthActions />
            </View>
        </ScrollView>
    );
}

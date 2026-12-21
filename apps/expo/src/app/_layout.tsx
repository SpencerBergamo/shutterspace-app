/**
 * @fileoverview Root Layout
 * @author Spencer Bergamo
 * @created 2025-08-04
 * 
 * Documentation References:
 * - ConvexProviderWithAuth: https://docs.convex.dev/api/modules/react#convexproviderwithauth
 */

import { ASSETS } from "@/src/constants/assets";
import { AppThemeProvider, useAppTheme } from "@/src/context/AppThemeContext";
import { useUploadQueueRunner } from "@/src/hooks/media/use-upload-queue-runner";
import { useUrlCacheCleanup } from "@/src/hooks/media/use-url-cache-cleanup";
import useFirebaseAuth from "@/src/hooks/use-firebase-token";
import { ActionSheetProvider } from "@expo/react-native-action-sheet";
import { GoogleSignin } from "@react-native-google-signin/google-signin";
import { ConvexProviderWithAuth, ConvexReactClient, useConvexAuth } from "convex/react";
import { useToolbarIconsReady } from "@/src/components/PlatformIcon/toolbar-icon";
import { useFonts } from "expo-font";
import { SplashScreen, Stack } from "expo-router";
import { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { SafeAreaProvider } from "react-native-safe-area-context";

SplashScreen.preventAutoHideAsync();

function AppLayout() {
    const { colors } = useAppTheme();
    const { isLoading, isAuthenticated } = useConvexAuth();
    // Resumes interrupted media uploads (network drops, app restarts) while signed in.
    useUploadQueueRunner();
    // Keeps the signed-URL SQLite table from growing forever.
    useUrlCacheCleanup();

    useEffect(() => {
        if (!isLoading) {
            SplashScreen.hideAsync();
        }
    }, [isLoading]);

    if (isLoading) return null;

    return (
        <Stack screenOptions={{
            headerShown: true,
            headerBackButtonDisplayMode: 'minimal',
            headerShadowVisible: false,
            headerTintColor: colors.grey1,
            headerStyle: {
                backgroundColor: colors.background,
            }
        }}>
            <Stack.Protected guard={isAuthenticated} >
                <Stack.Screen name="(home)" options={{ headerShown: false }} />
            </Stack.Protected>

            <Stack.Protected guard={!isAuthenticated} >
                <Stack.Screen name="welcome" options={{ headerShown: false }} />
                <Stack.Screen name="sign-in" options={{
                    headerTitle: ''
                }} />
                <Stack.Screen name="sign-up" options={{
                    headerTitle: '',
                }} />
            </Stack.Protected>

            <Stack.Screen name="+not-found" options={{ title: "Not Found" }} />
        </Stack>
    );
}

const convex = new ConvexReactClient(process.env.EXPO_PUBLIC_CONVEX_URL! as string, {
    unsavedChangesWarning: false,
    verbose: false,
});

export default function RootLayout() {

    const [fontsLoaded, fontError] = useFonts(ASSETS.fonts);
    // Android toolbar icons are rendered to images before any screen mounts.
    const toolbarIconsReady = useToolbarIconsReady();

    useEffect(() => {
        GoogleSignin.configure({
            webClientId: "772964121786-k7bm9fjhhac6mh5koi0nojd0tf7k3kaf.apps.googleusercontent.com",
            iosClientId: "772964121786-gdf4k494q4kq0882o9clht1hrfhaih15.apps.googleusercontent.com",
            offlineAccess: true,
        })
    }, []);

    if ((!fontsLoaded && !fontError) || !toolbarIconsReady) return null;

    return (
        <ConvexProviderWithAuth client={convex} useAuth={useFirebaseAuth}>
            <SafeAreaProvider>
                <GestureHandlerRootView style={{ flex: 1 }}>
                    <KeyboardProvider>
                        <AppThemeProvider>
                            <ActionSheetProvider>
                                <AppLayout />
                            </ActionSheetProvider>
                        </AppThemeProvider>
                    </KeyboardProvider>
                </GestureHandlerRootView>
            </SafeAreaProvider>
        </ConvexProviderWithAuth>
    );
}

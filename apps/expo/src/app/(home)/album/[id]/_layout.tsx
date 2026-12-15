import { AlbumGalleryProvider } from "@/src/context/AlbumGalleryContext";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import { ConvexError } from "convex/values";
import { Redirect, router, Stack, useLocalSearchParams, type ErrorBoundaryProps } from "expo-router";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

/** True when the backend rejected the caller as not a member of the album. */
function isAlbumAccessError(error: unknown): boolean {
    const message =
        error instanceof ConvexError
            ? String(error.data)
            : error instanceof Error
              ? error.message
              : String(error);
    return /not a member of this album|album not found/i.test(message);
}

/**
 * Album and media routes throw from their Convex subscriptions when the caller
 * can't see the album (e.g. a shared link opened by a non-member, or an album
 * deleted elsewhere). Show a recoverable screen instead of crashing.
 */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
    const { colors } = useAppTheme();
    const noAccess = isAlbumAccessError(error);

    return (
        <View style={[styles.container, { backgroundColor: colors.background }]}>
            <Text style={styles.emoji}>{noAccess ? "🔒" : "😕"}</Text>
            <Text style={[styles.title, { color: colors.text }]}>
                {noAccess ? "Album unavailable" : "Something went wrong"}
            </Text>
            <Text style={[styles.description, { color: colors.text }]}>
                {noAccess
                    ? "You're not a member of this album, or it no longer exists."
                    : "We couldn't load this album. Check your connection and try again."}
            </Text>

            {noAccess ? null : (
                <TouchableOpacity
                    onPress={() => void retry()}
                    style={[styles.button, { backgroundColor: colors.primary, marginBottom: 12 }]}
                >
                    <Text style={styles.buttonText}>Try Again</Text>
                </TouchableOpacity>
            )}
            <TouchableOpacity
                onPress={() => router.replace("/")}
                style={[styles.button, { backgroundColor: colors.primary }]}
            >
                <Text style={styles.buttonText}>Go Home</Text>
            </TouchableOpacity>
        </View>
    );
}

/**
 * Nested native Stack keeps headers / Stack.Toolbar working for album → media.
 * Parent (home) stack owns home → album; album index shows a back control
 * that pops the parent (see index screen options).
 *
 * Provider stays mounted across index / media / settings so gallery state is shared.
 */
export default function AlbumIdLayout() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const albumId = id as Id<"albums">;

    if (typeof id !== 'string') return <Redirect href="/(home)" />;

    return (
        <AlbumGalleryProvider albumId={albumId}>
            <Stack
                screenOptions={{
                    headerShown: true,
                    headerBackButtonDisplayMode: "minimal",
                    freezeOnBlur: true,
                }}
            >
                <Stack.Screen
                    name="index"
                    options={{
                        headerTransparent: true,
                        headerShadowVisible: false,
                        headerLargeTitleEnabled: false,
                        title: "Album",
                    }}
                />
                <Stack.Screen
                    name="settings"
                    options={{
                        headerTitle: "Settings",
                        presentation: "formSheet",
                        headerLargeTitleEnabled: false,
                    }}
                />
                <Stack.Screen
                    name="media/[mediaId]"
                    options={{
                        title: "",
                        headerTransparent: true,
                        headerShadowVisible: false,
                        // headerStyle: { backgroundColor: "transparent" },
                        headerBlurEffect: "none",
                    }}
                />
            </Stack>
        </AlbumGalleryProvider>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
    },
    emoji: {
        fontSize: 64,
        marginBottom: 16,
    },
    title: {
        fontSize: 24,
        fontWeight: "700",
        marginBottom: 12,
    },
    description: {
        fontSize: 16,
        textAlign: "center",
        opacity: 0.7,
        marginBottom: 32,
    },
    button: {
        paddingHorizontal: 32,
        paddingVertical: 12,
        borderRadius: 12,
    },
    buttonText: {
        color: "white",
        fontSize: 16,
        fontWeight: "600",
    },
});

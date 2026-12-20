import Avatar from "@/src/components/Avatar";
import { toolbarIcon } from "@/src/components/PlatformIcon/toolbar-icon";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { ALBUM_SORT_OPTIONS, type AlbumSortOption } from "@/src/lib/albumSort";
import type { AlbumLayout } from "@/src/store/useHomePreferences";
import type { Doc } from "@shutterspace/backend/convex/_generated/dataModel";
import * as Haptics from "expo-haptics";
import { router, Stack } from "expo-router";
import { Platform, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type HomeProfile = Pick<Doc<"profiles">, "nickname" | "avatarKey" | "ssoAvatarUrl">;

const AVATAR_SIZE = 32;
/** Height of the Compose floating toolbar `Stack.Toolbar` draws at the bottom on Android. */
const ANDROID_TOOLBAR_HEIGHT = 64;

const SORT_MENU: Record<AlbumSortOption, { title: string; icon: Parameters<typeof toolbarIcon>[0] }> = {
    updated: { title: "Recently Updated", icon: "clock" },
    name: { title: "Name", icon: "textformat" },
    created: { title: "Date Created", icon: "calendar" },
};

/** iOS 26 can host the header search bar inside the bottom toolbar. */
const SEARCH_IN_TOOLBAR = Platform.OS === "ios" && parseInt(String(Platform.Version), 10) >= 26;

/**
 * Space to leave under the albums so the last row clears the bottom toolbar.
 * iOS insets scroll views for its toolbar automatically; Android's floats over content.
 */
export function useBottomToolbarClearance() {
    const insets = useSafeAreaInsets();
    return Platform.OS === "android" ? insets.bottom + ANDROID_TOOLBAR_HEIGHT + 24 : 32;
}

interface HomeHeaderToolbarProps {
    profile: HomeProfile | null | undefined;
    sortBy: AlbumSortOption;
    onSortChange: (sortBy: AlbumSortOption) => void;
    layout: AlbumLayout;
    onLayoutChange: (layout: AlbumLayout) => void;
    /** Inbox rows changed since it was last opened (capped server-side at 100). */
    unreadCount: number;
    /** Friend requests waiting on the viewer. */
    friendRequestCount: number;
}

/** Header items: the avatar (profile & settings) leading; sort & view, friends and inbox trailing. */
export function HomeHeaderToolbar({
    profile,
    sortBy,
    onSortChange,
    layout,
    onLayoutChange,
    unreadCount,
    friendRequestCount,
}: HomeHeaderToolbarProps) {
    const { colors } = useAppTheme();

    const chooseSort = (next: AlbumSortOption) => {
        if (next === sortBy) return;
        void Haptics.selectionAsync();
        onSortChange(next);
    };
    const chooseLayout = (next: AlbumLayout) => {
        if (next === layout) return;
        void Haptics.selectionAsync();
        onLayoutChange(next);
    };

    return (
        <>
            {/* Leading: the avatar gets the same glass capsule as the trailing group, and the collapsed title centers between them. */}
            <Stack.Toolbar placement="left" tintColor={colors.text}>
                <Stack.Toolbar.View>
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
                </Stack.Toolbar.View>
            </Stack.Toolbar>

            <Stack.Toolbar placement="right" tintColor={colors.text}>

                {/* Sort & Layout */}
                <Stack.Toolbar.Menu
                    icon={"line.3.horizontal.decrease"}
                    // icon={toolbarIcon(layout === "grid" ? "grid2x2" : "list")}
                    accessibilityLabel={`Sort and view options. Sorted by ${SORT_MENU[sortBy].title}`}
                >
                    <Stack.Toolbar.Menu inline title="Sort By">
                        {ALBUM_SORT_OPTIONS.map((option) => (
                            <Stack.Toolbar.MenuAction
                                key={option.value}
                                icon={toolbarIcon(SORT_MENU[option.value].icon)}
                                isOn={option.value === sortBy}
                                onPress={() => chooseSort(option.value)}
                            >
                                {SORT_MENU[option.value].title}
                            </Stack.Toolbar.MenuAction>
                        ))}
                    </Stack.Toolbar.Menu>
                    <Stack.Toolbar.Menu inline title="View As">
                        <Stack.Toolbar.MenuAction
                            icon={toolbarIcon("grid2x2")}
                            isOn={layout === "grid"}
                            onPress={() => chooseLayout("grid")}
                        >
                            Grid
                        </Stack.Toolbar.MenuAction>
                        <Stack.Toolbar.MenuAction
                            icon={toolbarIcon("list")}
                            isOn={layout === "list"}
                            onPress={() => chooseLayout("list")}
                        >
                            List
                        </Stack.Toolbar.MenuAction>
                    </Stack.Toolbar.Menu>
                </Stack.Toolbar.Menu>

                {/* Friends (and, from there, My Code) */}
                <Stack.Toolbar.Button
                    icon={toolbarIcon("friends")}
                    accessibilityLabel={
                        friendRequestCount > 0 ? `Friends, ${friendRequestCount} new requests` : "Friends"
                    }
                    onPress={() => {
                        void Haptics.selectionAsync();
                        router.push("/(home)/friends");
                    }}
                >
                    {friendRequestCount > 0 ? (
                        <Stack.Toolbar.Badge>{friendRequestCount >= 100 ? "99+" : String(friendRequestCount)}</Stack.Toolbar.Badge>
                    ) : null}
                </Stack.Toolbar.Button>

                {/* Inbox */}
                <Stack.Toolbar.Button
                    icon={toolbarIcon("inbox")}
                    accessibilityLabel={unreadCount > 0 ? `Inbox, ${unreadCount} new` : "Inbox"}
                    onPress={() => {
                        void Haptics.selectionAsync();
                        router.push("/(home)/inbox");
                    }}
                >
                    {unreadCount > 0 ? (
                        <Stack.Toolbar.Badge>{unreadCount >= 100 ? "99+" : String(unreadCount)}</Stack.Toolbar.Badge>
                    ) : null}
                </Stack.Toolbar.Button>
            </Stack.Toolbar>
        </>
    );
}

interface HomeBottomToolbarProps {
    onCreate: () => void;
    onJoin: () => void;
    onCamera: () => void;
}

/**
 * Bottom toolbar, within thumb reach: search (iOS 26+), create/join and camera.
 * A UIToolbar on iOS, a Material floating toolbar on Android.
 */
export function HomeBottomToolbar({ onCreate, onJoin, onCamera }: HomeBottomToolbarProps) {
    const { colors } = useAppTheme();

    return (
        <Stack.Toolbar placement="bottom" tintColor={colors.text} backgroundColor={colors.surface}>

            <Stack.Toolbar.Button
                icon={toolbarIcon("camera")}
                accessibilityLabel="Open camera"
                onPress={() => {
                    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                    onCamera();
                }}
            />

            <Stack.Toolbar.Spacer />
            {SEARCH_IN_TOOLBAR ? <Stack.Toolbar.SearchBarSlot /> : <Stack.Toolbar.Spacer />}
            <Stack.Toolbar.Spacer />

            <Stack.Toolbar.Menu
                icon={toolbarIcon("add")}
                accessibilityLabel="Create or join an album"
                tintColor={colors.primary}
                variant="prominent"
            >
                <Stack.Toolbar.MenuAction
                    icon={toolbarIcon("albumAdd")}
                    onPress={() => {
                        void Haptics.selectionAsync();
                        onCreate();
                    }}
                >
                    New Album
                </Stack.Toolbar.MenuAction>
                <Stack.Toolbar.MenuAction
                    icon={toolbarIcon("ticket")}
                    onPress={() => {
                        void Haptics.selectionAsync();
                        onJoin();
                    }}
                >
                    Join with Invite
                </Stack.Toolbar.MenuAction>
            </Stack.Toolbar.Menu>

            {/* {SEARCH_IN_TOOLBAR ? null : <Stack.Toolbar.Spacer />} */}
        </Stack.Toolbar>
    );
}

import { toolbarIcon } from "@/src/components/PlatformIcon/toolbar-icon";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { ALBUM_SORT_OPTIONS, type AlbumSortOption } from "@/src/lib/albumSort";
import type { AlbumLayout } from "@/src/store/useHomePreferences";
import * as Haptics from "expo-haptics";
import { router, Stack } from "expo-router";
import { Platform } from "react-native";
import { HomeAvatarButton } from "./home-avatar-button";
import { HomeSearchBar } from "./home-search-bar";
import {
    badgeText,
    SORT_MENU,
    type HomeBottomToolbarProps,
    type HomeHeaderToolbarProps,
} from "./home-toolbars.types";

/** iOS 26 can host the header search bar inside the bottom toolbar. */
const SEARCH_IN_TOOLBAR = parseInt(String(Platform.Version), 10) >= 26;

/** Space to leave under the albums; iOS insets scroll views for its toolbar itself. */
export function useBottomToolbarClearance() {
    return 32;
}

/** Header items: the avatar (profile & settings) leading; sort & view, friends and inbox trailing. */
export function HomeHeaderToolbar({
    profile,
    search,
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
            <HomeSearchBar {...search} />
            {/* Leading: the avatar gets the same glass capsule as the trailing group, and the collapsed title centers between them. */}
            <Stack.Toolbar placement="left" tintColor={colors.text}>
                <Stack.Toolbar.View>
                    <HomeAvatarButton profile={profile} />
                </Stack.Toolbar.View>
            </Stack.Toolbar>

            <Stack.Toolbar placement="right" tintColor={colors.text}>

                {/* Sort & Layout */}
                <Stack.Toolbar.Menu
                    icon={toolbarIcon("filter")}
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
                    {friendRequestCount > 0 ? <Stack.Toolbar.Badge>{badgeText(friendRequestCount)}</Stack.Toolbar.Badge> : null}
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
                    {unreadCount > 0 ? <Stack.Toolbar.Badge>{badgeText(unreadCount)}</Stack.Toolbar.Badge> : null}
                </Stack.Toolbar.Button>
            </Stack.Toolbar>
        </>
    );
}

/** Bottom toolbar, within thumb reach: camera, search (iOS 26+) and create/join, in a UIToolbar. */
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

        </Stack.Toolbar>
    );
}

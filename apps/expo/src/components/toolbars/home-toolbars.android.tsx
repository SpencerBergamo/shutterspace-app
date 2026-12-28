import { toolbarIcon } from "@/src/components/PlatformIcon/toolbar-icon";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { ALBUM_SORT_OPTIONS, type AlbumSortOption } from "@/src/lib/albumSort";
import type { AlbumLayout } from "@/src/store/useHomePreferences";
import { router, Stack } from "expo-router";
import { View } from "react-native";
import { Fab, FabMenu } from "./android/fab";
import { ToolbarMenuItem } from "./android/toolbar-items";
import { useFabClearance } from "./android/use-fab-clearance";
import { HomeAvatarButton } from "./home-avatar-button";
import { HomeSearchBar } from "./home-search-bar";
import {
    badgeText,
    SORT_MENU,
    type HomeBottomToolbarProps,
    type HomeHeaderToolbarProps,
} from "./home-toolbars.types";
import { WORDMARK_GAP } from "./use-wordmark-font-size";

/** Space to leave under the albums so the last row scrolls clear of the FABs. */
export const useBottomToolbarClearance = useFabClearance;

/**
 * Header items, as Material top app bar actions: the avatar leading; sort & view,
 * friends and inbox trailing. Every icon is a Material Symbol (`toolbarIcon`),
 * since Android toolbar items need an image source.
 */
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
        onSortChange(next);
    };
    const chooseLayout = (next: AlbumLayout) => {
        if (next === layout) return;
        onLayoutChange(next);
    };

    return (
        <>
            <HomeSearchBar {...search} />
            <Stack.Toolbar placement="left" tintColor={colors.text}>
                <Stack.Toolbar.View>
                    {/* The title starts right where this view ends. */}
                    <View style={{ paddingRight: WORDMARK_GAP }}>
                        <HomeAvatarButton profile={profile} />
                    </View>
                </Stack.Toolbar.View>
            </Stack.Toolbar>

            <Stack.Toolbar placement="right" tintColor={colors.text}>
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

                <Stack.Toolbar.Button
                    icon={toolbarIcon("friends")}
                    accessibilityLabel={
                        friendRequestCount > 0 ? `Friends, ${friendRequestCount} new requests` : "Friends"
                    }
                    onPress={() => router.push("/(home)/friends")}
                >
                    {friendRequestCount > 0 ? <Stack.Toolbar.Badge>{badgeText(friendRequestCount)}</Stack.Toolbar.Badge> : null}
                </Stack.Toolbar.Button>

                <Stack.Toolbar.Button
                    icon={toolbarIcon("inbox")}
                    accessibilityLabel={unreadCount > 0 ? `Inbox, ${unreadCount} new` : "Inbox"}
                    onPress={() => router.push("/(home)/inbox")}
                >
                    {unreadCount > 0 ? <Stack.Toolbar.Badge>{badgeText(unreadCount)}</Stack.Toolbar.Badge> : null}
                </Stack.Toolbar.Button>
            </Stack.Toolbar>
        </>
    );
}

/**
 * Bottom actions, within thumb reach: Material FABs in the bottom corners, the
 * camera on the left and a teal + on the right that opens create/join. Search
 * lives in the top app bar on Android (iOS 26 puts it in its bottom toolbar).
 *
 * Not `Stack.Toolbar placement="bottom"`: its Android host covers the whole
 * screen and swallows touches meant for the albums underneath.
 */
export function HomeBottomToolbar({ onCreate, onJoin, onCamera }: HomeBottomToolbarProps) {
    return (
        <>
            <Fab side="start" tone="surface" icon="camera" accessibilityLabel="Open camera" onPress={onCamera} />
            <FabMenu side="end" icon="add" accessibilityLabel="Create or join an album">
                <ToolbarMenuItem icon="albumAdd" onPress={onCreate}>
                    New Album
                </ToolbarMenuItem>
                <ToolbarMenuItem icon="ticket" onPress={onJoin}>
                    Join with Invite
                </ToolbarMenuItem>
            </FabMenu>
        </>
    );
}

import type { PlatformIconName } from "@/src/components/PlatformIcon/platform-icon.types";
import type { AlbumSortOption } from "@/src/lib/albumSort";
import type { AlbumLayout } from "@/src/store/useHomePreferences";
import type { Doc } from "@shutterspace/backend/convex/_generated/dataModel";

export type HomeProfile = Pick<Doc<"profiles">, "nickname" | "avatarKey" | "ssoAvatarUrl">;

export interface HomeHeaderToolbarProps {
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

export interface HomeBottomToolbarProps {
    onCreate: () => void;
    onJoin: () => void;
    onCamera: () => void;
}

export const SORT_MENU: Record<AlbumSortOption, { title: string; icon: PlatformIconName }> = {
    updated: { title: "Recently Updated", icon: "clock" },
    name: { title: "Name", icon: "textformat" },
    created: { title: "Date Created", icon: "calendar" },
};

/** Toolbar badges cap at two digits. */
export const badgeText = (count: number) => (count >= 100 ? "99+" : String(count));

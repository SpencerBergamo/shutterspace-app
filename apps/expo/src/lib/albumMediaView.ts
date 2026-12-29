import type { ImageIconName, ToolbarIconName } from "@/src/components/PlatformIcon/platform-icon.types";
import type { MediaView } from "@shutterspace/backend/types/Media";

export type { MediaView };
export { MEDIA_VIEWS } from "@shutterspace/backend/types/Media";

export const DEFAULT_MEDIA_VIEW: MediaView = "recents";

/** The menu is a `Stack.Toolbar` menu on iOS and an `@expo/ui` one on Android. */
type MenuIconName = ToolbarIconName & ImageIconName;

/** Filter menu rows; `label` is what the pill shows while that view is active. */
export const MEDIA_VIEW_MENU: Record<MediaView, { title: string; label: string; icon: MenuIconName }> = {
    recents: { title: "Recents", label: "Recents", icon: "clock" },
    oldest: { title: "Oldest First", label: "Oldest", icon: "history" },
    captured: { title: "Date Captured", label: "Captured", icon: "camera" },
    mine: { title: "Uploaded by Me", label: "My Uploads", icon: "person" },
};

/** Not built yet; shown disabled at the end of the filter menu. */
export const FAVORITES_COMING_SOON = { title: "Favorited", subtitle: "Coming Soon", icon: "like" as MenuIconName };

/** Phones choose between these; tablets always use a 5-column grid. */
export type GalleryLayout = "grid3" | "grid4";

export const GALLERY_LAYOUTS: GalleryLayout[] = ["grid3", "grid4"];

export const GALLERY_LAYOUT_MENU: Record<GalleryLayout, { title: string; icon: MenuIconName; columns: number }> = {
    grid3: { title: "3 Columns", icon: "grid3x3", columns: 3 },
    grid4: { title: "4 Columns", icon: "grid4x4", columns: 4 },
};

/** In-flight uploads are newest, so they only have an obvious place in these views. */
export function viewShowsPendingUploads(view: MediaView) {
    return view === "recents" || view === "mine";
}

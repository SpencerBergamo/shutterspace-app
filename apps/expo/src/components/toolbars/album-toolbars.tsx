import type { AlbumBottomToolbarProps, AlbumHeaderToolbarProps } from "./album-toolbars.types";

// Platform versions: album-toolbars.ios.tsx and album-toolbars.android.tsx.
// TODO(web): web toolbars are out of scope for now; these render nothing.
export function AlbumHeaderToolbar(_props: AlbumHeaderToolbarProps): null {
    return null;
}

export function AlbumBottomToolbar(_props: AlbumBottomToolbarProps): null {
    return null;
}

export function useAlbumBottomClearance() {
    return 32;
}

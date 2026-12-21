import type { HomeBottomToolbarProps, HomeHeaderToolbarProps } from "./home-toolbars.types";

// Platform versions: home-toolbars.ios.tsx and home-toolbars.android.tsx.
// TODO(web): web toolbars are out of scope for now; these render nothing.
export function useBottomToolbarClearance() {
    return 32;
}

export function HomeHeaderToolbar(_props: HomeHeaderToolbarProps): null {
    return null;
}

export function HomeBottomToolbar(_props: HomeBottomToolbarProps): null {
    return null;
}

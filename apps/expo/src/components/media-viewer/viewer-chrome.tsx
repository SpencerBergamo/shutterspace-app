import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

/**
 * Visibility of the media viewer's overlay ("chrome"): the top bar, the bottom
 * actions, and a video's playback controls.
 *
 * - A single tap toggles it; zooming in hides it.
 * - While the active video plays, the top and bottom actions stay hidden and
 *   only the playback controls follow `visible`.
 */
export interface ViewerChrome {
    /** The user wants the chrome shown (tap-toggled, cleared by zoom). */
    visible: boolean;
    toggle: () => void;
    setVisible: (visible: boolean) => void;
    /** The item on screen is a video that's playing. */
    videoPlaying: boolean;
    setVideoPlaying: (playing: boolean) => void;
    /** Height of the bottom actions bar, so video controls can sit right above it. */
    actionsHeight: number;
    setActionsHeight: (height: number) => void;
}

const ViewerChromeContext = createContext<ViewerChrome | null>(null);

export function ViewerChromeProvider({ children }: { children: ReactNode }) {
    const [visible, setVisible] = useState(true);
    const [videoPlaying, setVideoPlaying] = useState(false);
    const [actionsHeight, setActionsHeight] = useState(0);

    const value = useMemo<ViewerChrome>(
        () => ({
            visible,
            toggle: () => setVisible((v) => !v),
            setVisible,
            videoPlaying,
            setVideoPlaying,
            actionsHeight,
            setActionsHeight,
        }),
        [visible, videoPlaying, actionsHeight],
    );

    return <ViewerChromeContext.Provider value={value}>{children}</ViewerChromeContext.Provider>;
}

/** Null outside the media viewer (e.g. tests rendering a ViewerItem alone). */
export function useViewerChrome(): ViewerChrome | null {
    return useContext(ViewerChromeContext);
}

/** Whether the top bar and bottom actions are showing. */
export function actionsShown(chrome: Pick<ViewerChrome, "visible" | "videoPlaying">): boolean {
    return chrome.visible && !chrome.videoPlaying;
}

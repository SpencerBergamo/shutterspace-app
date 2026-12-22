import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

/**
 * Visibility of the media viewer's overlay ("chrome"): the top bar, the bottom
 * actions, and a video's playback controls. They always show and hide together.
 *
 * - A single tap toggles it; zooming in hides it.
 * - Starting a video hides it; pausing or reaching the end brings it back.
 */
export interface ViewerChrome {
    /** Whether the chrome is showing. */
    visible: boolean;
    toggle: () => void;
    setVisible: (visible: boolean) => void;
    /** Height of the bottom actions bar, so video controls can sit right above it. */
    actionsHeight: number;
    setActionsHeight: (height: number) => void;
}

const ViewerChromeContext = createContext<ViewerChrome | null>(null);

export function ViewerChromeProvider({ children }: { children: ReactNode }) {
    const [visible, setVisible] = useState(true);
    const [actionsHeight, setActionsHeight] = useState(0);

    const value = useMemo<ViewerChrome>(
        () => ({
            visible,
            toggle: () => setVisible((v) => !v),
            setVisible,
            actionsHeight,
            setActionsHeight,
        }),
        [visible, actionsHeight],
    );

    return <ViewerChromeContext.Provider value={value}>{children}</ViewerChromeContext.Provider>;
}

/** Null outside the media viewer (e.g. tests rendering a ViewerItem alone). */
export function useViewerChrome(): ViewerChrome | null {
    return useContext(ViewerChromeContext);
}

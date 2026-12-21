import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import { Platform, StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const FooterInsetContext = createContext(0);

/**
 * Bottom padding for a footer pinned to the bottom of a `SnapSheet` (e.g. a
 * comment field), so it stays clear of Android's navigation bar. Zero on iOS,
 * whose sheets keep content clear of the home indicator and keyboard themselves.
 */
export function useSheetFooterInset(): number {
    return useContext(FooterInsetContext);
}

/**
 * Wraps a sheet's content and works out how much of the navigation bar its
 * bottom still runs under. Material's sheet opens edge to edge, under the bar,
 * but once the keyboard has been up it keeps an inset of its own (and with a
 * docked keyboard it sits above it). Either way the sheet's top stays put and
 * this content gets shorter, so the footer pads by whatever part of the bar the
 * sheet hasn't already given up.
 */
export function SheetFooterInsetProvider({ children }: { children: ReactNode }) {
    if (Platform.OS !== "android") return <>{children}</>;
    return <AndroidFooterInset>{children}</AndroidFooterInset>;
}

function AndroidFooterInset({ children }: { children: ReactNode }) {
    const { bottom: navBarHeight } = useSafeAreaInsets();
    const { height: windowHeight } = useWindowDimensions();
    /** The content's height edge to edge (its tallest), per window height (rotation resets it). */
    const fullHeight = useRef({ windowHeight, height: 0 });
    const [inset, setInset] = useState(navBarHeight);

    const onLayout = ({ nativeEvent }: LayoutChangeEvent) => {
        const { height } = nativeEvent.layout;
        if (height <= 0) return;
        const full = fullHeight.current;
        if (full.windowHeight !== windowHeight) fullHeight.current = { windowHeight, height };
        else if (height > full.height) full.height = height;
        const givenUp = fullHeight.current.height - height;
        setInset(Math.max(0, Math.round(navBarHeight - givenUp)));
    };

    return (
        <View style={styles.fill} onLayout={onLayout}>
            <FooterInsetContext.Provider value={inset}>{children}</FooterInsetContext.Provider>
        </View>
    );
}

const styles = StyleSheet.create({
    fill: {
        flex: 1,
    },
});

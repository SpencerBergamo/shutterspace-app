import { useEffect, useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { SHEET_INSET } from "./sheet-metrics";

const SLIDE_MS = 320;

interface SheetPagesProps {
    /** Width of the sheet's content area. */
    width: number;
    /** False shows `main`; true slides `detail` in from the right. */
    showDetail: boolean;
    main: ReactNode;
    /**
     * A page with its own back button (see `SheetHeader`, `SheetBackButton`).
     * It gets the main page's full height, so it can centre content with `flex: 1`.
     */
    detail: ReactNode;
}

/**
 * Two pages in one sheet, like a navigation push: the detail slides in from
 * the right over the main page, and back slides it out again. The sheet keeps
 * the main page's height (or the detail's, if that is taller), so it doesn't
 * resize while paging.
 */
export function SheetPages({ width, showDetail, main, detail }: SheetPagesProps) {
    const progress = useSharedValue(showDetail ? 1 : 0);
    const [mainHeight, setMainHeight] = useState(0);
    const [detailHeight, setDetailHeight] = useState(0);
    // Past the sheet's content inset too, so a page leaves from the sheet's edge, not from inside it.
    const distance = width + SHEET_INSET * 2;

    useEffect(() => {
        progress.value = withTiming(showDetail ? 1 : 0, { duration: SLIDE_MS, easing: Easing.out(Easing.cubic) });
    }, [showDetail, progress]);

    const mainStyle = useAnimatedStyle(() => ({
        transform: [{ translateX: -progress.value * distance }],
    }));
    const detailStyle = useAnimatedStyle(() => ({
        transform: [{ translateX: (1 - progress.value) * distance }],
    }));

    return (
        <View style={{ width, minHeight: detailHeight }}>
            <Animated.View
                style={mainStyle}
                onLayout={(event) => setMainHeight(event.nativeEvent.layout.height)}
                pointerEvents={showDetail ? "none" : "auto"}
                accessibilityElementsHidden={showDetail}
                importantForAccessibility={showDetail ? "no-hide-descendants" : "auto"}
            >
                {main}
            </Animated.View>
            <Animated.View
                testID="sheet-detail-page"
                // At least the main page's height (so it can centre content with flex: 1),
                // or its own if taller; the container grows to match.
                style={[styles.detail, { width, minHeight: mainHeight }, detailStyle]}
                onLayout={(event) => setDetailHeight(event.nativeEvent.layout.height)}
                pointerEvents={showDetail ? "auto" : "none"}
                accessibilityElementsHidden={!showDetail}
                importantForAccessibility={showDetail ? "auto" : "no-hide-descendants"}
            >
                {detail}
            </Animated.View>
        </View>
    );
}

const styles = StyleSheet.create({
    detail: {
        position: "absolute",
        top: 0,
        left: 0,
    },
});

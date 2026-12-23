import { useEffect, useState } from "react";
import { Platform, StyleSheet, View } from "react-native";

/** Short enough that the footer keeps up with the keyboard's ~300ms animation. */
const REDRAW_MS = 50;

/**
 * Keeps an Android sheet's React content the same size as the sheet while the
 * keyboard opens and closes. Render it next to the sheet (not inside), only while
 * the sheet is open.
 *
 * Material shrinks the sheet for the keyboard, but Expo UI passes the new size to
 * React Native only when the window *behind* the sheet next draws (`ShadowNodeProxy`
 * in expo-modules-core waits for that window's pre-draw). Under a sheet that window
 * is idle, so a pinned input stayed hidden behind the keyboard, then stayed raised
 * after it closed. Repainting one near-invisible pixel there keeps the sizes coming.
 * Remove this once Expo flushes the size without waiting for a draw.
 */
export function SheetResizePump() {
    if (Platform.OS !== "android") return null;
    return <RepaintingPixel />;
}

function RepaintingPixel() {
    const [on, setOn] = useState(false);
    useEffect(() => {
        const timer = setInterval(() => setOn((value) => !value), REDRAW_MS);
        return () => clearInterval(timer);
    }, []);
    return <View pointerEvents="none" collapsable={false} style={[styles.pixel, { opacity: on ? 0.01 : 0.02 }]} />;
}

const styles = StyleSheet.create({
    pixel: {
        position: "absolute",
        top: 0,
        left: 0,
        width: 1,
        height: 1,
        backgroundColor: "#000000",
    },
});

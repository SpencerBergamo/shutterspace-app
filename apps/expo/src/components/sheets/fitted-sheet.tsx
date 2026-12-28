import { BottomSheet, BottomSheetView } from "@expo/ui/community/bottom-sheet";
import { StyleSheet, View } from "react-native";
import type { FittedSheetProps } from "./fitted-sheet.types";

/**
 * A native sheet sized to its content. Android's Material sheet already caps
 * its own width on tablets (640dp, centered), so `width` is only used by iOS.
 *
 * Material's own drag handle sits in a 48dp strip that content can't draw into, so
 * it's replaced by a grabber floating over the content, as on iOS. The whole sheet
 * still drags. Material also keeps content above the navigation bar; `insetColor`
 * paints that strip.
 */
export function FittedSheet({
    isPresented,
    onDismiss,
    backgroundColor,
    insetColor = backgroundColor,
    children,
}: FittedSheetProps) {
    return (
        <BottomSheet
            index={isPresented ? 0 : -1}
            enablePanDownToClose
            handleComponent={null}
            backgroundStyle={{ backgroundColor: insetColor }}
            onClose={onDismiss}
        >
            <BottomSheetView>
                <View style={{ backgroundColor }}>
                    {children}
                    <View pointerEvents="none" style={styles.grabber} />
                </View>
            </BottomSheetView>
        </BottomSheet>
    );
}

const styles = StyleSheet.create({
    grabber: {
        position: "absolute",
        top: 8,
        alignSelf: "center",
        width: 32,
        height: 4,
        borderRadius: 2,
        // Mid-grey, so it shows on light, dark and camera backgrounds.
        backgroundColor: "#8E8E93",
    },
});

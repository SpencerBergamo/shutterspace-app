import { BottomSheet, Group, Host, RNHostView } from "@expo/ui/swift-ui";
import {
    interactiveDismissDisabled,
    presentationBackground,
    presentationDragIndicator,
    presentationSizing,
} from "@expo/ui/swift-ui/modifiers";
import { View } from "react-native";
import type { FittedSheetProps } from "./fitted-sheet.types";

/** Space between the native drag indicator and the content, as the community sheet leaves. */
const DRAG_INDICATOR_GAP = 16;

/**
 * A native sheet sized to its content, built from the SwiftUI primitives rather
 * than the community `BottomSheet`: that one's React Native wrapper stretches to
 * the window, so on iPad (where `fitted` sizing hugs the content) the sheet
 * spanned the screen. Here the content is laid out at `width`, so iPad gets a
 * centered card that width; iPhone's edge-attached sheet is unchanged.
 */
export function FittedSheet({ isPresented, onDismiss, backgroundColor, width, children }: FittedSheetProps) {
    return (
        <Host style={{ position: "absolute" }} pointerEvents="none">
            <BottomSheet
                isPresented={isPresented}
                onIsPresentedChange={(presented) => {
                    if (!presented) onDismiss();
                }}
                fitToContents
            >
                <Group
                    modifiers={[
                        presentationSizing("fitted"),
                        presentationDragIndicator("visible"),
                        interactiveDismissDisabled(false),
                        presentationBackground(backgroundColor),
                    ]}
                >
                    <RNHostView matchContents>
                        <View style={{ width, paddingTop: DRAG_INDICATOR_GAP }}>{children}</View>
                    </RNHostView>
                </Group>
            </BottomSheet>
        </Host>
    );
}

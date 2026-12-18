import { Host, RNHostView } from "@expo/ui";
import { BottomSheet, Group, ZStack } from "@expo/ui/swift-ui";
import {
    clipped,
    frame,
    ignoreSafeArea,
    onGeometryChange,
    type PresentationDetent,
    presentationDetents,
    presentationDragIndicator,
} from "@expo/ui/swift-ui/modifiers";
import { useState } from "react";
import { View } from "react-native";
import type { UploadSheetHostProps } from "./upload-sheet-host.types";

/** The geometry reports every frame of a drag; only the settled height matters. */
const SETTLE_MS = 120;

/**
 * iOS: the SwiftUI sheet directly (the universal `BottomSheet` insets content 16pt).
 * Two React Native layers, neither of which re-lays out while the sheet moves:
 * the content, fixed at full-screen size and pinned to the top (the sheet clips it),
 * and the accessory, sized to itself and pinned to the bottom by SwiftUI.
 */
export function UploadSheetHost({
    isPresented,
    onDismiss,
    children,
    contentSize,
    accessory,
    onVisibleHeightChange,
}: UploadSheetHostProps) {
    const [detent, setDetent] = useState<PresentationDetent>("medium");

    // A trailing debounce that lives as long as the sheet does.
    const [settled] = useState(() => {
        let timer: ReturnType<typeof setTimeout> | undefined;
        return (height: number, report: ((height: number) => void) | undefined) => {
            clearTimeout(timer);
            timer = setTimeout(() => report?.(height), SETTLE_MS);
        };
    });

    return (
        <Host style={{ position: "absolute" }} pointerEvents="none">
            <BottomSheet
                isPresented={isPresented}
                onIsPresentedChange={(presented) => {
                    if (presented) return;
                    setDetent("medium");
                    onDismiss();
                }}
            >
                <ZStack
                    alignment="bottom"
                    modifiers={[
                        frame({ maxWidth: Infinity, maxHeight: Infinity }),
                        ignoreSafeArea({ regions: "container", edges: "bottom" }),
                        onGeometryChange(({ height }) => settled(height, onVisibleHeightChange)),
                        presentationDetents(["medium", "large"], { selection: detent, onSelectionChange: setDetent }),
                        presentationDragIndicator("visible"),
                    ]}
                >
                    <Group
                        modifiers={[
                            frame({ width: contentSize.width, height: contentSize.height }),
                            // min 0: take the sheet's size, not the oversized content's, and hang it from the top.
                            frame({ minWidth: 0, maxWidth: Infinity, minHeight: 0, maxHeight: Infinity, alignment: "top" }),
                            clipped(),
                        ]}
                    >
                        <RNHostView>{children}</RNHostView>
                    </Group>
                    {accessory ? (
                        <RNHostView matchContents>
                            {/* Screen-wide and centered, like the content, so the two line up. */}
                            <View style={{ width: contentSize.width, alignItems: "center" }} pointerEvents="box-none">
                                {accessory}
                            </View>
                        </RNHostView>
                    ) : null}
                </ZStack>
            </BottomSheet>
        </Host>
    );
}

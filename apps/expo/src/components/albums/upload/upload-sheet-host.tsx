import { BottomSheet, RNHostView } from "@expo/ui";
import { View } from "react-native";
import type { UploadSheetHostProps } from "./upload-sheet-host.types";

/** Android (and default): the universal Material sheet, half height and draggable to full. */
export function UploadSheetHost({ isPresented, onDismiss, children, accessory }: UploadSheetHostProps) {
    return (
        <BottomSheet isPresented={isPresented} onDismiss={onDismiss} snapPoints={["half", "full"]}>
            <RNHostView>
                <View style={{ flex: 1 }}>
                    {children}
                    {accessory ? (
                        <View
                            style={{ position: "absolute", left: 0, right: 0, bottom: 0, alignItems: "center" }}
                            pointerEvents="box-none"
                        >
                            {accessory}
                        </View>
                    ) : null}
                </View>
            </RNHostView>
        </BottomSheet>
    );
}

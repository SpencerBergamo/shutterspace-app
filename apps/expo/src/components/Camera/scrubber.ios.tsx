import { Host, Slider } from "@expo/ui/swift-ui";
import { tint } from "@expo/ui/swift-ui/modifiers";
import { StyleSheet } from "react-native";
import type { ScrubberProps } from "./scrubber.types";

/**
 * Native SwiftUI slider: on iOS 26 its thumb is Liquid Glass and morphs while dragging.
 * The native view ignores `fraction` updates mid-drag and only reports user changes.
 */
export default function Scrubber({ fraction, onScrubStart, onScrub, onScrubEnd }: ScrubberProps) {
  return (
    <Host style={styles.host} colorScheme="dark">
      <Slider
        value={fraction}
        min={0}
        max={1}
        onValueChange={onScrub}
        onEditingChanged={(isEditing) => (isEditing ? onScrubStart() : onScrubEnd())}
        modifiers={[tint("#FFFFFF")]}
      />
    </Host>
  );
}

const styles = StyleSheet.create({
  host: {
    flex: 1,
    height: 32,
  },
});

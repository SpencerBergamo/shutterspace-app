import { useMemo, useState } from "react";
import { StyleSheet, View, type LayoutChangeEvent } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import type { ScrubberProps } from "./scrubber.types";

const THUMB_SIZE = 14;

/** Custom track + thumb (Android). Tap or drag anywhere on the track to seek. */
export default function Scrubber({ fraction, duration, onScrubStart, onScrub, onScrubEnd }: ScrubberProps) {
  const [trackWidth, setTrackWidth] = useState(0);
  const [active, setActive] = useState(false);

  const gesture = useMemo(() => {
    const toFraction = (x: number) => (trackWidth > 0 ? Math.min(1, Math.max(0, x / trackWidth)) : 0);
    return Gesture.Pan()
      // Activate immediately so a plain tap on the track also seeks.
      .minDistance(0)
      .runOnJS(true)
      .onBegin((event) => {
        setActive(true);
        onScrubStart();
        onScrub(toFraction(event.x));
      })
      .onUpdate((event) => onScrub(toFraction(event.x)))
      .onFinalize(() => {
        setActive(false);
        onScrubEnd();
      });
  }, [trackWidth, onScrubStart, onScrub, onScrubEnd]);

  const handleLayout = (event: LayoutChangeEvent) => setTrackWidth(event.nativeEvent.layout.width);

  return (
    <GestureDetector gesture={gesture}>
      <View
        style={styles.hitArea}
        onLayout={handleLayout}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Playback position"
        accessibilityValue={{ min: 0, max: Math.round(duration), now: Math.round(fraction * duration) }}
      >
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${fraction * 100}%` }]} />
        </View>
        <View
          pointerEvents="none"
          style={[
            styles.thumb,
            active && styles.thumbActive,
            { left: fraction * trackWidth - THUMB_SIZE / 2 },
          ]}
        />
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  hitArea: {
    flex: 1,
    height: 32,
    justifyContent: "center",
  },
  track: {
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255, 255, 255, 0.3)",
    overflow: "hidden",
  },
  fill: {
    height: "100%",
    backgroundColor: "white",
  },
  thumb: {
    position: "absolute",
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: THUMB_SIZE / 2,
    backgroundColor: "white",
  },
  thumbActive: {
    transform: [{ scale: 1.3 }],
  },
});

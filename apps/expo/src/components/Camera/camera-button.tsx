import { useMemo, useRef } from "react";
import { StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { CONTROL_BUTTON_SIZE } from "./camera-control-button";

/** How long the shutter must be held before it switches from photo to video. */
export const VIDEO_HOLD_DELAY_MS = 150;

/** Diameter of the shutter while recording (its largest size); the shutter slot is sized to it. */
export const SHUTTER_SIZE = 88;

/** Gap between the shutter slot and the side controls in the controls row. */
export const CONTROLS_ROW_GAP = 40;

/** Horizontal distance from the shutter centre to the lock target centre. */
export const LOCK_TRAVEL = SHUTTER_SIZE / 2 + CONTROLS_ROW_GAP + CONTROL_BUTTON_SIZE / 2;

/** Fraction of `LOCK_TRAVEL` the finger must slide left (from where it pressed) to lock recording. */
const LOCK_THRESHOLD = 0.75;

interface CameraButtonProps {
  /** Tap (released before the hold delay) → take a photo. */
  onPress?: () => void;
  /** Held past the hold delay → start recording. */
  onHoldStart?: () => void;
  /** Released after a hold (without locking) → stop recording. */
  onHoldEnd?: () => void;
  /** Slid left far enough while holding → keep recording after release. */
  onLock?: () => void;
  /** Tapped while locked → stop recording. */
  onStopPress?: () => void;
  /** A photo is being taken and processed. */
  capturing?: boolean;
  recording?: boolean;
  locked?: boolean;
  disabled?: boolean;
  /** 0 → 1 as the finger slides toward the lock target. Written by this component. */
  lockProgress?: SharedValue<number>;
}

export default function CameraButton({
  onPress,
  onHoldStart,
  onHoldEnd,
  onLock,
  onStopPress,
  capturing = false,
  recording = false,
  locked = false,
  disabled = false,
  lockProgress,
}: CameraButtonProps) {
  const pressed = useSharedValue(0);
  /** A hold gesture is active and hasn't been handed off to the lock yet. */
  const holdingRef = useRef(false);
  const lockedRef = useRef(false);

  const gesture = useMemo(() => {
    const resetLockProgress = () => {
      if (lockProgress) lockProgress.value = withTiming(0, { duration: 150 });
    };

    if (locked) {
      return Gesture.Tap()
        .enabled(!disabled)
        .runOnJS(true)
        .onEnd((_event, success) => {
          if (success) onStopPress?.();
        });
    }

    const tap = Gesture.Tap()
      .maxDuration(VIDEO_HOLD_DELAY_MS)
      .enabled(!disabled)
      .runOnJS(true)
      .onBegin(() => {
        pressed.value = withTiming(1, { duration: 80 });
      })
      .onFinalize(() => {
        pressed.value = withTiming(0, { duration: 120 });
      })
      .onEnd((_event, success) => {
        if (success) onPress?.();
      });

    const hold = Gesture.Pan()
      .activateAfterLongPress(VIDEO_HOLD_DELAY_MS)
      .enabled(!disabled)
      .runOnJS(true)
      .onStart(() => {
        holdingRef.current = true;
        lockedRef.current = false;
        onHoldStart?.();
      })
      .onUpdate((event) => {
        if (lockedRef.current) return;
        // The shutter stays put; only the lock target reacts to the slide.
        const distance = Math.min(LOCK_TRAVEL, Math.max(0, -event.translationX));
        if (lockProgress) lockProgress.value = distance / LOCK_TRAVEL;

        if (distance >= LOCK_TRAVEL * LOCK_THRESHOLD) {
          lockedRef.current = true;
          resetLockProgress();
          onLock?.();
        }
      })
      .onFinalize(() => {
        resetLockProgress();
        if (holdingRef.current && !lockedRef.current) onHoldEnd?.();
        holdingRef.current = false;
      });

    // Whichever recognises first wins: a quick release is a tap, a hold becomes video.
    return Gesture.Race(hold, tap);
  }, [locked, disabled, onPress, onHoldStart, onHoldEnd, onLock, onStopPress, pressed, lockProgress]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 - pressed.value * 0.05 }],
  }));

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View
        accessible
        accessibilityRole="button"
        accessibilityLabel={locked ? "Stop recording" : "Shutter"}
        accessibilityHint={
          locked
            ? undefined
            : "Tap to take a photo, hold to record a video, slide left while holding to lock"
        }
        accessibilityState={{ disabled, busy: capturing }}
        style={[
          styles.outerRing,
          recording && styles.outerRingRecording,
          disabled && styles.disabled,
          animatedStyle,
        ]}
      >
        <View style={[styles.innerCircle, capturing && styles.innerCapturing, recording && styles.innerRecording]} />
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  outerRing: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 4,
    borderColor: "white",
    justifyContent: "center",
    alignItems: "center",
  },
  outerRingRecording: {
    width: SHUTTER_SIZE,
    height: SHUTTER_SIZE,
    borderRadius: SHUTTER_SIZE / 2,
  },
  innerCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: "white",
  },
  innerCapturing: {
    opacity: 0.6,
    transform: [{ scale: 0.85 }],
  },
  innerRecording: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: "#ff3b30",
  },
  disabled: {
    opacity: 0.5,
  },
});

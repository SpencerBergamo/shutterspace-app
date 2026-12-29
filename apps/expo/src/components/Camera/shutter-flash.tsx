import { useEffect } from "react";
import { StyleSheet } from "react-native";
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from "react-native-reanimated";

interface ShutterFlashProps {
  /** Increment to blink. */
  count: number;
}

// A single fade, not movement, and the only visual sign of a capture: keep it with Reduce Motion on.
const reduceMotion = ReduceMotion.Never;

/** Blinks the viewfinder black the moment a photo is taken, before the file is ready. */
export default function ShutterFlash({ count }: ShutterFlashProps) {
  const opacity = useSharedValue(0);

  useEffect(() => {
    if (count === 0) return;
    opacity.set(
      withSequence(
        withTiming(1, { duration: 40, reduceMotion }),
        withTiming(1, { duration: 50, reduceMotion }),
        withTiming(0, { duration: 180, reduceMotion }),
      ),
    );
  }, [count, opacity]);

  const animatedStyle = useAnimatedStyle(() => ({ opacity: opacity.get() }));

  return <Animated.View pointerEvents="none" style={[styles.flash, animatedStyle]} />;
}

const styles = StyleSheet.create({
  flash: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "black",
  },
});

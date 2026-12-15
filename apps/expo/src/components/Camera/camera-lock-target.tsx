import PlatformIcon from "@/src/components/PlatformIcon/platform-icon";
import Animated, {
  interpolate,
  useAnimatedStyle,
  type SharedValue,
} from "react-native-reanimated";
import { ACTIVE_ICON_COLOR, ControlCircle } from "./camera-control-button";

interface CameraLockTargetProps {
  /** 0 → 1 as the shutter is dragged toward this target. */
  progress: SharedValue<number>;
  locked: boolean;
}

/** Drop zone shown beside the shutter while recording; sliding onto it locks recording. */
export default function CameraLockTarget({ progress, locked }: CameraLockTargetProps) {
  const animatedStyle = useAnimatedStyle(() => ({
    opacity: locked ? 1 : interpolate(progress.value, [0, 1], [0.7, 1]),
    transform: [{ scale: locked ? 1 : interpolate(progress.value, [0, 1], [1, 1.2]) }],
  }));

  return (
    <Animated.View
      accessible
      accessibilityLabel={locked ? "Recording locked" : "Slide left to lock recording"}
      style={animatedStyle}
    >
      <ControlCircle>
        <PlatformIcon
          name={locked ? "lock" : "lockOpen"}
          size={20}
          color={locked ? ACTIVE_ICON_COLOR : "white"}
        />
      </ControlCircle>
    </Animated.View>
  );
}

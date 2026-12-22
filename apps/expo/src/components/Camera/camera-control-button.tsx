import PlatformIcon from "@/src/components/PlatformIcon/platform-icon";
import type { PlatformIconName } from "@/src/components/PlatformIcon/platform-icon.types";
import {
  GlassView,
  isGlassEffectAPIAvailable,
  isLiquidGlassAvailable,
} from "expo-glass-effect";
import type { ReactNode } from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

/** Diameter of the round side controls (flash, flip, lock target). */
export const CONTROL_BUTTON_SIZE = 48;
export const ACTIVE_ICON_COLOR = "#FFD60A";

/** iOS 26+ with the glass effect API: `GlassSurface` draws Liquid Glass. */
export const liquidGlassEnabled =
  Platform.OS === "ios" && isLiquidGlassAvailable() && isGlassEffectAPIAvailable();

interface CameraControlButtonProps {
  icon: PlatformIconName;
  accessibilityLabel: string;
  onPress: () => void;
  /** Highlights the icon (e.g. flash on). */
  active?: boolean;
  disabled?: boolean;
}

/** Camera-overlay surface: Liquid Glass on iOS 26+, translucent dark fill elsewhere. */
export function GlassSurface({
  children,
  style,
  interactive = false,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  interactive?: boolean;
}) {
  if (liquidGlassEnabled) {
    return (
      <GlassView
        style={[styles.surface, style]}
        glassEffectStyle="clear"
        colorScheme="dark"
        isInteractive={interactive}
      >
        {children}
      </GlassView>
    );
  }
  return <View style={[styles.surface, styles.fallback, style]}>{children}</View>;
}

/** 48pt round glass surface. */
export function ControlCircle({
  children,
  interactive = false,
}: {
  children: ReactNode;
  interactive?: boolean;
}) {
  return (
    <GlassSurface style={styles.circle} interactive={interactive}>
      {children}
    </GlassSurface>
  );
}

/** Round secondary camera control (flash, flip). Liquid Glass on iOS 26+, translucent circle elsewhere. */
export default function CameraControlButton({
  icon,
  accessibilityLabel,
  onPress,
  active = false,
  disabled = false,
}: CameraControlButtonProps) {
  const iconNode = (
    <PlatformIcon name={icon} size={22} color={active ? ACTIVE_ICON_COLOR : "white"} />
  );

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected: active, disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [
        disabled && styles.disabled,
        // Glass handles its own press feedback when interactive.
        !liquidGlassEnabled && pressed && styles.pressed,
      ]}
    >
      <ControlCircle interactive={!disabled}>{iconNode}</ControlCircle>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  surface: {
    overflow: "hidden",
  },
  circle: {
    width: CONTROL_BUTTON_SIZE,
    height: CONTROL_BUTTON_SIZE,
    borderRadius: CONTROL_BUTTON_SIZE / 2,
    justifyContent: "center",
    alignItems: "center",
  },
  fallback: {
    backgroundColor: "rgba(0, 0, 0, 0.4)",
  },
  pressed: {
    opacity: 0.7,
  },
  disabled: {
    opacity: 0.4,
  },
});

import PlatformIcon from "@/src/components/PlatformIcon/platform-icon";
import { useAppTheme } from "@/src/context/AppThemeContext";
import {
  CameraView,
  useCameraPermissions,
  type BarcodeScanningResult,
} from "expo-camera";
import * as Device from "expo-device";
import * as Haptics from "expo-haptics";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Keyboard,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import CameraEdgeMarks from "@/src/components/Camera/camera-edge-marks";
import { SHEET_ICON_BUTTON_SIZE, SHEET_INSET } from "./sheet-metrics";

const REVEAL_MS = 380;
export const SCAN_TOGGLE_SIZE = SHEET_ICON_BUTTON_SIZE;
/** The toggle's distance from the sheet's visible left and top edges, equal on both. */
export const SCAN_TOGGLE_INSET = SHEET_INSET;
const FRAME_SIZE = 220;
const BRACKET = 26;
const BRACKET_THICKNESS = 4;

/** Where the sheet's content sits and what the caller should lay out around the toggle. */
export interface ScanRevealLayout {
  /** True while the scanner covers the content: hide it from accessibility. */
  hidden: boolean;
  /** Equal left/right margin that centres a `groupWidth`-wide group in the sheet. */
  margin: number;
  /** Top/bottom padding that makes the visible margin match `margin`, net of the bleeds. */
  paddingTop: number;
  paddingBottom: number;
}

interface QrScanRevealProps<T> {
  /** Width of the content group; the side margins centre it. */
  groupWidth: number;
  /** Smallest side margin, for narrow sheets. */
  minMargin?: number;
  /**
   * The sheet's width, to centre the group before the first layout. Defaults to
   * the window's. Pass it for content-sized sheets on tablets: the iPad sheet
   * hugs its content, so margins sized from the window would make it span the screen.
   */
  sheetWidth?: number;
  /**
   * How far the sheet draws past this view's content, above (e.g. a grabber
   * strip) and below (e.g. the bottom safe area). The camera bleeds into both
   * so it fills the whole visible sheet; the sheet's own shape clips its corners.
   */
  bleedTop?: number;
  bleedBottom?: number;
  /** Turns a scanned QR payload into a result, or null if it isn't one we accept. */
  parse: (data: string) => T | null;
  /** Called once, with the first accepted code. */
  onScanned: (result: T) => void;
  /**
   * Called with true once the scanner fully covers the sheet, and false as it starts
   * to close, to match any part of the sheet the camera can't bleed into.
   */
  onCoveredChange?: (covered: boolean) => void;
  /** Shown over the camera while scanning. */
  hint: string;
  /** Shown after a QR code `parse` rejects. */
  rejectedHint: string;
  /** Shown when camera access hasn't been granted. */
  permissionText: string;
  /** The sheet's normal content. */
  children: (layout: ScanRevealLayout) => ReactNode;
}

/**
 * Sheet content with a QR scanner behind a top-left button: pressing it grows a
 * circle from the button into a camera view filling the sheet, and pressing it
 * again (now "Back") shrinks it away. Put it directly inside the sheet.
 */
export function QrScanReveal<T>({
  groupWidth,
  minMargin = 16,
  sheetWidth,
  bleedTop = 0,
  bleedBottom = 0,
  parse,
  onScanned,
  onCoveredChange,
  hint,
  rejectedHint,
  permissionText,
  children,
}: QrScanRevealProps<T>) {
  const { colors } = useAppTheme();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [scanning, setScanning] = useState(false);
  // Stays mounted through the closing animation, then unmounts so the camera turns off.
  const [cameraMounted, setCameraMounted] = useState(false);
  const [permission, requestPermission] = useCameraPermissions();
  const reveal = useSharedValue(0);
  const windowWidth = useWindowDimensions().width;
  // Fires when the opening or closing animation ends.
  const revealTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (revealTimer.current) clearTimeout(revealTimer.current);
    },
    [],
  );

  // In content coordinates, which start `bleedTop` below the sheet's visible top edge.
  const toggleTop = SCAN_TOGGLE_INSET - bleedTop;
  // Where the reveal circle grows from: the toggle's centre.
  const originX = SCAN_TOGGLE_INSET + SCAN_TOGGLE_SIZE / 2;
  const originY = toggleTop + SCAN_TOGGLE_SIZE / 2;

  const toggleScanner = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (revealTimer.current) clearTimeout(revealTimer.current);
    const easing = Easing.out(Easing.cubic);

    if (!scanning) {
      Keyboard.dismiss();
      setCameraMounted(true);
      setScanning(true);
      reveal.value = withTiming(1, { duration: REVEAL_MS, easing });
      revealTimer.current = setTimeout(
        () => onCoveredChange?.(true),
        REVEAL_MS,
      );
      if (permission && !permission.granted && permission.canAskAgain)
        void requestPermission();
    } else {
      setScanning(false);
      onCoveredChange?.(false);
      reveal.value = withTiming(0, { duration: REVEAL_MS, easing });
      revealTimer.current = setTimeout(
        () => setCameraMounted(false),
        REVEAL_MS,
      );
    }
  };

  // Before the first layout, estimate from the sheet (or window); floating sheets are a little narrower.
  const margin = Math.max(
    minMargin,
    ((size.width || sheetWidth || windowWidth) - groupWidth) / 2,
  );

  // Large enough at full reveal to cover the corner farthest from the origin.
  const maxRadius = Math.hypot(
    Math.max(originX, size.width - originX),
    Math.max(originY + bleedTop, size.height + bleedBottom - originY),
  );

  const circleStyle = useAnimatedStyle(() => {
    const radius =
      SCAN_TOGGLE_SIZE / 2 + reveal.value * (maxRadius - SCAN_TOGGLE_SIZE / 2);
    return {
      left: originX - radius,
      top: originY - radius,
      width: radius * 2,
      height: radius * 2,
      borderRadius: radius,
      opacity: reveal.value === 0 ? 0 : 1,
    };
  });
  // Counter-offset so the camera stays pinned to the sheet while the circle grows around it.
  const cameraStyle = useAnimatedStyle(() => {
    const radius =
      SCAN_TOGGLE_SIZE / 2 + reveal.value * (maxRadius - SCAN_TOGGLE_SIZE / 2);
    return { left: radius - originX, top: radius - originY - bleedTop };
  });

  return (
    <View
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        setSize({ width, height });
      }}
    >
      {children({
        hidden: scanning,
        margin,
        paddingTop: Math.max(0, margin - bleedTop),
        paddingBottom: Math.max(0, margin - bleedBottom),
      })}

      {cameraMounted ? (
        <Animated.View
          testID="scanner-reveal"
          style={[styles.circle, circleStyle]}
        >
          <Animated.View
            style={[
              styles.camera,
              {
                width: size.width,
                height: size.height + bleedTop + bleedBottom,
              },
              cameraStyle,
            ]}
          >
            <QrScannerView
              active={scanning}
              permission={permission}
              requestPermission={requestPermission}
              parse={parse}
              onScanned={onScanned}
              hint={hint}
              rejectedHint={rejectedHint}
              permissionText={permissionText}
            />
          </Animated.View>
        </Animated.View>
      ) : null}

      <Pressable
        testID="scanner-toggle"
        accessibilityRole="button"
        accessibilityLabel={scanning ? "Back" : "Scan a code"}
        hitSlop={8}
        onPress={toggleScanner}
        style={({ pressed }) => [
          styles.toggle,
          {
            top: toggleTop,
            backgroundColor: scanning ? "rgba(255,255,255,0.2)" : colors.grey2,
          },
          pressed && { opacity: 0.7 },
        ]}
      >
        <PlatformIcon
          name={scanning ? "chevronLeft" : "scan"}
          size={20}
          color={scanning ? "#FFFFFF" : colors.text}
        />
      </Pressable>
    </View>
  );
}

function QrScannerView<T>({
  active,
  permission,
  requestPermission,
  parse,
  onScanned,
  hint,
  rejectedHint,
  permissionText,
}: {
  active: boolean;
  permission: ReturnType<typeof useCameraPermissions>[0];
  requestPermission: () => Promise<unknown>;
  parse: (data: string) => T | null;
  onScanned: (result: T) => void;
  hint: string;
  rejectedHint: string;
  permissionText: string;
}) {
  const { colors } = useAppTheme();
  const [rejected, setRejected] = useState(false);
  const handled = useRef(false);
  const lastRejected = useRef<string | null>(null);

  // Fires many times a second while a code is in view.
  const onBarcodeScanned = ({ data }: BarcodeScanningResult) => {
    if (handled.current || !active) return;
    const result = parse(data);
    if (result === null) {
      if (lastRejected.current !== data) {
        lastRejected.current = data;
        setRejected(true);
        void Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Warning,
        );
      }
      return;
    }
    handled.current = true;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onScanned(result);
  };

  // The simulator draws no camera feed: mark the edges where it would render.
  if (!Device.isDevice) {
    return (
      <View testID="scanner-simulator" style={[styles.fill, styles.centered]}>
        <CameraEdgeMarks />
        <Text style={styles.simulatorLabel}>Simulated camera</Text>
      </View>
    );
  }

  if (!permission) return <View style={styles.fill} />;

  if (!permission.granted) {
    return (
      <View style={[styles.fill, styles.centered, styles.permission]}>
        <PlatformIcon name="camera" size={30} color="#FFFFFF" />
        <Text style={styles.permissionText}>{permissionText}</Text>
        <Pressable
          testID="scanner-allow-camera"
          accessibilityRole="button"
          onPress={() =>
            permission.canAskAgain
              ? requestPermission()
              : Linking.openSettings()
          }
          style={({ pressed }) => [
            styles.permissionButton,
            { backgroundColor: colors.primary },
            pressed && { opacity: 0.8 },
          ]}
        >
          <Text style={styles.permissionButtonText}>
            {permission.canAskAgain ? "Allow Camera" : "Open Settings"}
          </Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.fill}>
      <CameraView
        style={styles.fill}
        facing="back"
        active={active}
        barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
        onBarcodeScanned={onBarcodeScanned}
      />
      <View pointerEvents="none" style={[styles.fill, styles.centered]}>
        <View style={styles.frame}>
          <View style={[styles.bracket, styles.topLeft]} />
          <View style={[styles.bracket, styles.topRight]} />
          <View style={[styles.bracket, styles.bottomLeft]} />
          <View style={[styles.bracket, styles.bottomRight]} />
        </View>
      </View>
      <View pointerEvents="none" style={styles.hintWrap}>
        <Text
          accessibilityLiveRegion="polite"
          style={[styles.hint, rejected && { color: "#FFD60A" }]}
        >
          {rejected ? rejectedHint : hint}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  toggle: {
    position: "absolute",
    left: SCAN_TOGGLE_INSET,
    width: SCAN_TOGGLE_SIZE,
    height: SCAN_TOGGLE_SIZE,
    borderRadius: SCAN_TOGGLE_SIZE / 2,
    alignItems: "center",
    justifyContent: "center",
  },
  circle: {
    position: "absolute",
    overflow: "hidden",
    backgroundColor: "#000000",
  },
  camera: {
    position: "absolute",
  },
  fill: {
    ...StyleSheet.absoluteFill,
  },
  centered: {
    alignItems: "center",
    justifyContent: "center",
  },
  simulatorLabel: {
    color: "#888888",
    fontSize: 15,
  },
  permission: {
    gap: 14,
    padding: 32,
  },
  permissionText: {
    color: "#FFFFFF",
    fontSize: 16,
    lineHeight: 22,
    textAlign: "center",
  },
  permissionButton: {
    height: 44,
    paddingHorizontal: 22,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  permissionButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "600",
  },
  frame: {
    width: FRAME_SIZE,
    height: FRAME_SIZE,
  },
  bracket: {
    position: "absolute",
    width: BRACKET,
    height: BRACKET,
    borderColor: "#FFFFFF",
  },
  topLeft: {
    top: 0,
    left: 0,
    borderTopWidth: BRACKET_THICKNESS,
    borderLeftWidth: BRACKET_THICKNESS,
    borderTopLeftRadius: 12,
  },
  topRight: {
    top: 0,
    right: 0,
    borderTopWidth: BRACKET_THICKNESS,
    borderRightWidth: BRACKET_THICKNESS,
    borderTopRightRadius: 12,
  },
  bottomLeft: {
    bottom: 0,
    left: 0,
    borderBottomWidth: BRACKET_THICKNESS,
    borderLeftWidth: BRACKET_THICKNESS,
    borderBottomLeftRadius: 12,
  },
  bottomRight: {
    bottom: 0,
    right: 0,
    borderBottomWidth: BRACKET_THICKNESS,
    borderRightWidth: BRACKET_THICKNESS,
    borderBottomRightRadius: 12,
  },
  hintWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 16,
    alignItems: "center",
  },
  hint: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "600",
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    overflow: "hidden",
    backgroundColor: "rgba(0,0,0,0.5)",
  },
});

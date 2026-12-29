import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";

const SIZE = 44;
const STROKE = 3;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** Circular upload progress with the percentage inside, for use over a dimmed preview. */
export function UploadProgressRing({ percent, dimmed }: { percent: number; dimmed?: boolean }) {
  return (
    <View testID="upload-progress" style={[styles.container, dimmed && styles.dimmed]}>
      <Svg width={SIZE} height={SIZE} style={styles.ring}>
        <Circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} stroke="rgba(255,255,255,0.35)" strokeWidth={STROKE} fill="none" />
        <Circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          stroke="white"
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={CIRCUMFERENCE * (1 - percent / 100)}
          fill="none"
        />
      </Svg>
      <Text style={styles.label} allowFontScaling={false}>{`${percent}%`}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { width: SIZE, height: SIZE, justifyContent: "center", alignItems: "center" },
  dimmed: { opacity: 0.6 },
  // Start at 12 o'clock.
  ring: { ...StyleSheet.absoluteFill, transform: [{ rotate: "-90deg" }] },
  label: { color: "white", fontSize: 11, fontWeight: "600", fontVariant: ["tabular-nums"] },
});

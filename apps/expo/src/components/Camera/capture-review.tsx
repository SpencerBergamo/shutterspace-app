import PlatformIcon from "@/src/components/PlatformIcon/platform-icon";
import type { CameraType } from "expo-camera";
import { Image } from "expo-image";
import { VideoView } from "expo-video";
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { useMockPlayback, useVideoPlayback, type Playback } from "./use-playback";
import VideoPlaybackControls from "./video-playback-controls";

/** A capture waiting for the user to save or discard it. */
export interface ReviewMedia {
  type: "photo" | "video";
  uri: string;
  /** Recording length, used for simulated playback. */
  durationMs?: number;
  facing: CameraType;
  flash: boolean;
  /** Photo pixel size (videos: unknown until processed server-side). */
  width?: number;
  height?: number;
  /** Epoch ms when the capture finished; stored as the media's date taken. */
  capturedAt: number;
}

interface CaptureReviewProps {
  media: ReviewMedia;
  /** Simulator: render a stand-in surface and a fake player instead of the real file. */
  isMock: boolean;
  /** Where the playback controls sit (above the bottom bar). */
  controlsStyle?: StyleProp<ViewStyle>;
}

function Controls({ playback, style }: { playback: Playback; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.controls, style]}>
      <VideoPlaybackControls playback={playback} />
    </View>
  );
}

function RealVideo({ uri, controlsStyle }: { uri: string; controlsStyle?: StyleProp<ViewStyle> }) {
  const { player, playback } = useVideoPlayback(uri);
  return (
    <>
      <VideoView
        player={player}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        nativeControls={false}
      />
      <Controls playback={playback} style={controlsStyle} />
    </>
  );
}

function MockSurface({
  media,
  children,
}: {
  media: ReviewMedia;
  children?: React.ReactNode;
}) {
  const details = [
    media.facing === "back" ? "Back camera" : "Front camera",
    media.flash ? (media.type === "video" ? "Torch" : "Flash") : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <View style={[StyleSheet.absoluteFill, styles.mockSurface]}>
      <PlatformIcon name={media.type === "photo" ? "camera" : "play"} size={56} color="white" />
      <Text style={styles.mockTitle}>
        Simulated {media.type === "photo" ? "photo" : "video"}
      </Text>
      <Text style={styles.mockDetails}>{details}</Text>
      {children}
    </View>
  );
}

function MockVideo({
  media,
  controlsStyle,
}: {
  media: ReviewMedia;
  controlsStyle?: StyleProp<ViewStyle>;
}) {
  const playback = useMockPlayback(Math.max(1, (media.durationMs ?? 0) / 1000));
  return (
    <>
      <MockSurface media={media}>
        {/* Large running clock so play/pause/scrub are easy to verify by eye. */}
        <Text style={styles.mockClock}>{playback.currentTime.toFixed(1)}s</Text>
      </MockSurface>
      <Controls playback={playback} style={controlsStyle} />
    </>
  );
}

/** Full-screen preview of the last capture, layered over the camera. */
export default function CaptureReview({ media, isMock, controlsStyle }: CaptureReviewProps) {
  return (
    <Animated.View entering={FadeIn.duration(150)} style={[StyleSheet.absoluteFill, styles.root]}>
      {media.type === "photo" ? (
        isMock ? (
          <MockSurface media={media} />
        ) : (
          <Image source={{ uri: media.uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
        )
      ) : isMock ? (
        <MockVideo media={media} controlsStyle={controlsStyle} />
      ) : (
        <RealVideo uri={media.uri} controlsStyle={controlsStyle} />
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    backgroundColor: "black",
  },
  controls: {
    position: "absolute",
    left: 16,
    right: 16,
  },
  mockSurface: {
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#2a2340",
  },
  mockTitle: {
    color: "white",
    fontSize: 20,
    fontWeight: "700",
    marginTop: 8,
  },
  mockDetails: {
    color: "rgba(255, 255, 255, 0.6)",
    fontSize: 14,
  },
  mockClock: {
    color: "white",
    fontSize: 44,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    marginTop: 16,
  },
});

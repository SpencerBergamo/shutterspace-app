import PlatformIcon from "@/src/components/PlatformIcon/platform-icon";
import { useCallback, useRef, useState } from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import { GlassSurface } from "./camera-control-button";
import Scrubber from "./scrubber";
import type { Playback } from "./use-playback";

export const PLAYBACK_BAR_HEIGHT = 48;

function formatTime(seconds: number) {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${(whole % 60).toString().padStart(2, "0")}`;
}

interface VideoPlaybackControlsProps {
  playback: Playback;
  /** Off where play/pause is drawn elsewhere (the media viewer centres it). */
  showPlayButton?: boolean;
}

/** Play/pause + scrubber for reviewing a recorded clip, on a Liquid Glass bar (iOS 26+). */
export default function VideoPlaybackControls({ playback, showPlayButton = true }: VideoPlaybackControlsProps) {
  const { playing, currentTime, duration, play, pause, seek } = playback;
  /** Position shown while scrubbing, so the UI follows the finger rather than the player. */
  const [scrubFraction, setScrubFraction] = useState<number | null>(null);
  const wasPlayingRef = useRef(false);

  const fraction = scrubFraction ?? (duration > 0 ? Math.min(1, currentTime / duration) : 0);

  const handleScrubStart = useCallback(() => {
    wasPlayingRef.current = playing;
    pause();
  }, [playing, pause]);

  const handleScrub = useCallback(
    (next: number) => {
      setScrubFraction(next);
      seek(next * duration);
    },
    [seek, duration],
  );

  const handleScrubEnd = useCallback(() => {
    setScrubFraction(null);
    if (wasPlayingRef.current) play();
  }, [play]);

  return (
    <GlassSurface style={styles.container}>
      {showPlayButton ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={playing ? "Pause" : "Play"}
          onPress={playing ? pause : play}
          hitSlop={10}
          style={styles.playButton}
        >
          <PlatformIcon name={playing ? "pause" : "play"} size={18} color="white" />
        </Pressable>
      ) : null}

      <Text style={styles.time}>{formatTime(fraction * duration)}</Text>

      <Scrubber
        fraction={fraction}
        duration={duration}
        onScrubStart={handleScrubStart}
        onScrub={handleScrub}
        onScrubEnd={handleScrubEnd}
      />

      <Text style={styles.time}>{formatTime(duration)}</Text>
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    height: PLAYBACK_BAR_HEIGHT,
    paddingHorizontal: 14,
    borderRadius: PLAYBACK_BAR_HEIGHT / 2,
  },
  playButton: {
    width: 24,
    alignItems: "center",
  },
  time: {
    color: "white",
    fontSize: 13,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
    minWidth: 32,
    textAlign: "center",
  },
});

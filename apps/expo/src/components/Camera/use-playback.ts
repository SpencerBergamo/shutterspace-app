import { useEvent, useEventListener } from "expo";
import { useVideoPlayer, type VideoPlayer } from "expo-video";
import { useCallback, useEffect, useRef, useState } from "react";

/** Common surface for real (expo-video) and simulated playback, so one set of controls drives both. */
export interface Playback {
  playing: boolean;
  /** Seconds. */
  currentTime: number;
  /** Seconds; 0 until known. */
  duration: number;
  play: () => void;
  pause: () => void;
  /** Seconds, clamped to the clip. */
  seek: (time: number) => void;
}

const TICK_SECONDS = 0.05;
/** Within this many seconds of the end counts as "finished", so Play restarts from the top. */
const END_EPSILON = 0.1;

/** Auto-playing player for a recorded clip; plays once and stops at the end. */
export function useVideoPlayback(uri: string): { player: VideoPlayer; playback: Playback } {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = false;
    p.timeUpdateEventInterval = TICK_SECONDS;
    p.play();
  });
  return { player, playback: usePlayerPlayback(player) };
}

/** `Playback` for an existing expo-video player (e.g. one whose source is set later). */
export function usePlayerPlayback(player: VideoPlayer): Playback {
  const { isPlaying } = useEvent(player, "playingChange", { isPlaying: player.playing });
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/immutability -- native player object, not React state
    player.timeUpdateEventInterval = TICK_SECONDS;
  }, [player]);
  useEventListener(player, "timeUpdate", (event) => setCurrentTime(event.currentTime));
  useEventListener(player, "sourceLoad", (event) => setDuration(event.duration));
  // The last timeUpdate can land just short of the end; snap so the bar reads full.
  useEventListener(player, "playToEnd", () => setCurrentTime(player.duration));

  const seek = useCallback(
    (time: number) => {
      // eslint-disable-next-line react-hooks/immutability -- native player object, not React state
      player.currentTime = Math.min(Math.max(0, time), duration || player.duration);
    },
    [player, duration],
  );

  return {
    playing: isPlaying,
    currentTime,
    duration,
    play: () => {
      const end = duration || player.duration;
      // eslint-disable-next-line react-hooks/immutability -- native player object, not React state
      if (end > 0 && player.currentTime >= end - END_EPSILON) player.currentTime = 0;
      player.play();
    },
    pause: () => player.pause(),
    seek,
  };
}

/** Fake clock standing in for a video player on the simulator; stops at the end like the real one. */
export function useMockPlayback(duration: number): Playback {
  const [playing, setPlaying] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const lastTick = useRef(0);

  useEffect(() => {
    if (!playing || duration <= 0) return;
    lastTick.current = Date.now();
    const interval = setInterval(() => {
      const now = Date.now();
      const delta = (now - lastTick.current) / 1000;
      lastTick.current = now;
      setCurrentTime((time) => {
        const next = time + delta;
        if (next < duration) return next;
        setPlaying(false);
        return duration;
      });
    }, TICK_SECONDS * 1000);
    return () => clearInterval(interval);
  }, [playing, duration]);

  const seek = useCallback(
    (time: number) => setCurrentTime(Math.min(Math.max(0, time), duration)),
    [duration],
  );

  return {
    playing,
    currentTime,
    duration,
    play: () => {
      setCurrentTime((time) => (time >= duration - END_EPSILON ? 0 : time));
      setPlaying(true);
    },
    pause: () => setPlaying(false),
    seek,
  };
}

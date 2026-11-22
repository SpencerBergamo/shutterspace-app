import {
  CameraButton,
  CameraControlButton,
  CameraLockTarget,
  CameraPlaceholder,
  type MockCameraEvent,
} from "@/src/components/Camera";
import {
  CameraView,
  useCameraPermissions,
  useMicrophonePermissions,
  type CameraMode,
  type CameraType,
} from "expo-camera";
import Constants from "expo-constants";
import * as Haptics from "expo-haptics";
import { router, Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useSharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/**
 * Switching `mode` reconfigures the native capture session (Android rebinds
 * CameraX use cases, iOS adds the movie/audio outputs). Give it a moment
 * before calling `recordAsync`, otherwise the call can fail.
 */
const MODE_SWITCH_SETTLE_MS = 250;

/** Simulated shutter latency so the mock feels like a real capture. */
const MOCK_PHOTO_DELAY_MS = 150;
const MOCK_EVENT_LIMIT = 6;

type CapturedMedia = { type: "photo" | "video"; uri: string };

function formatDuration(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

export default function CameraScreen() {
  const insets = useSafeAreaInsets();
  const cameraRef = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [micPermission, requestMicPermission] = useMicrophonePermissions();
  const [facing, setFacing] = useState<CameraType>("back");
  const [flashEnabled, setFlashEnabled] = useState(false);
  const [mode, setMode] = useState<CameraMode>("picture");
  const [isRecording, setIsRecording] = useState(false);
  /** Slid onto the lock while holding: recording continues after release until Stop is tapped. */
  const [isLocked, setIsLocked] = useState(false);
  const lockProgress = useSharedValue(0);
  const [isCapturingPhoto, setIsCapturingPhoto] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  /** True while the user's finger is down on the shutter after the hold delay. */
  const holdingRef = useRef(false);

  /**
   * The simulator has no camera hardware, so every capture is faked there.
   * The controls and flow stay identical so features can be tested end-to-end.
   */
  const isMock = !Constants.isDevice;
  const cameraAvailable = isMock || !!permission?.granted;

  const [mockEvents, setMockEvents] = useState<MockCameraEvent[]>([]);
  const [shutterCount, setShutterCount] = useState(0);
  const mockEventId = useRef(0);
  /** Resolves the in-flight mock recording, standing in for `stopRecording()`. */
  const mockStopRef = useRef<(() => void) | null>(null);
  const recordingStartedAt = useRef(0);

  const logMockEvent = useCallback(
    (label: string) => {
      if (!isMock) return;
      const event = { id: ++mockEventId.current, label, at: new Date() };
      setMockEvents((current) => [event, ...current].slice(0, MOCK_EVENT_LIMIT));
    },
    [isMock],
  );

  const takePicture = useCallback(async () => {
    if (!isMock) return cameraRef.current?.takePictureAsync();
    await new Promise((resolve) => setTimeout(resolve, MOCK_PHOTO_DELAY_MS));
    setShutterCount((count) => count + 1);
    return { uri: `mock://photo-${Date.now()}.jpg` };
  }, [isMock]);

  const recordVideo = useCallback(async () => {
    if (!isMock) return cameraRef.current?.recordAsync();
    return new Promise<{ uri: string }>((resolve) => {
      mockStopRef.current = () => resolve({ uri: `mock://video-${Date.now()}.mov` });
    });
  }, [isMock]);

  const stopRecording = useCallback(() => {
    if (!isMock) {
      cameraRef.current?.stopRecording();
      return;
    }
    mockStopRef.current?.();
    mockStopRef.current = null;
  }, [isMock]);

  const handleCaptured = useCallback(
    (media: CapturedMedia) => {
      // TODO: hand off to the upload / album picker flow.
      if (__DEV__) console.log("[camera] captured", media);
      if (media.type === "photo") {
        logMockEvent(`📸 Photo captured${flashEnabled ? " (flash)" : ""}`);
      } else {
        const seconds = Math.round((Date.now() - recordingStartedAt.current) / 1000);
        logMockEvent(`🎥 Video saved (${formatDuration(seconds)})`);
      }
    },
    [logMockEvent, flashEnabled],
  );

  const handleExit = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace("/(home)");
  }, []);

  const handleTakePhoto = useCallback(async () => {
    if (!cameraAvailable || isCapturingPhoto || mode !== "picture") return;
    setIsCapturingPhoto(true);
    try {
      const photo = await takePicture();
      if (photo) handleCaptured({ type: "photo", uri: photo.uri });
    } catch (error) {
      console.warn("[camera] takePictureAsync failed", error);
    } finally {
      setIsCapturingPhoto(false);
    }
  }, [cameraAvailable, isCapturingPhoto, mode, takePicture, handleCaptured]);

  const handleHoldStart = useCallback(async () => {
    if (!cameraAvailable || isCapturingPhoto) return;
    holdingRef.current = true;

    if (!isMock && !micPermission?.granted) {
      const result = await requestMicPermission();
      // The permission prompt steals the touch, so don't auto-start after it.
      holdingRef.current = false;
      if (!result.granted) console.warn("[camera] microphone permission denied");
      return;
    }

    setMode("video");
  }, [cameraAvailable, isCapturingPhoto, isMock, micPermission?.granted, requestMicPermission]);

  const handleHoldEnd = useCallback(() => {
    if (!holdingRef.current) return;
    holdingRef.current = false;
    stopRecording();
  }, [stopRecording]);

  const handleLock = useCallback(() => {
    // Ignore if the hold was already abandoned (e.g. the mic prompt interrupted it).
    if (!holdingRef.current) return;
    setIsLocked(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    logMockEvent("🔒 Recording locked");
  }, [logMockEvent]);

  const handleStopPress = useCallback(() => {
    holdingRef.current = false;
    setIsLocked(false);
    stopRecording();
  }, [stopRecording]);

  // Once the session is in video mode, start recording (if the user is still holding).
  useEffect(() => {
    if (mode !== "video") return;

    const timeout = setTimeout(async () => {
      if (!holdingRef.current || (!isMock && !cameraRef.current)) {
        setIsLocked(false);
        setMode("picture");
        return;
      }
      recordingStartedAt.current = Date.now();
      setIsRecording(true);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      logMockEvent(`⏺ Recording started${flashEnabled && facing === "back" ? " (torch)" : ""}`);
      try {
        const video = await recordVideo();
        if (video) handleCaptured({ type: "video", uri: video.uri });
      } catch (error) {
        console.warn("[camera] recordAsync failed", error);
      } finally {
        holdingRef.current = false;
        setIsRecording(false);
        setIsLocked(false);
        setMode("picture");
      }
      // The simulator has no capture session to reconfigure, so start immediately there.
    }, isMock ? 0 : MODE_SWITCH_SETTLE_MS);

    return () => clearTimeout(timeout);
    // flashEnabled/facing are only read for the log label; changing them mustn't restart recording.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, isMock, recordVideo, handleCaptured, logMockEvent]);

  // Recording timer.
  useEffect(() => {
    if (!isRecording) {
      setElapsed(0);
      return;
    }
    const startedAt = Date.now();
    const interval = setInterval(() => {
      setElapsed(Math.floor((Date.now() - startedAt) / 1000));
    }, 250);
    return () => clearInterval(interval);
  }, [isRecording]);

  // Never leave a recording running if the screen goes away.
  useEffect(() => {
    return () => {
      holdingRef.current = false;
      stopRecording();
    };
  }, [stopRecording]);

  const handleToggleFlash = () => {
    const next = !flashEnabled;
    setFlashEnabled(next);
    logMockEvent(next ? "⚡️ Flash on" : "⚡️ Flash off");
  };
  const handleFlipCamera = () => {
    const next = facing === "back" ? "front" : "back";
    setFacing(next);
    logMockEvent(`🔄 Switched to ${next} camera`);
  };

  const isVideoActive = mode === "video" || isRecording;

  return (
    <>
      <StatusBar style="light" />

      <Stack.Toolbar placement="left">
        <Stack.Toolbar.Button
          icon="xmark"
          accessibilityLabel="Close camera"
          onPress={handleExit}
        />
      </Stack.Toolbar>

      <View style={styles.container} collapsable={false}>
        {isMock ? (
          <CameraPlaceholder
            variant="simulator"
            facing={facing}
            flashEnabled={flashEnabled}
            isRecording={isRecording}
            events={mockEvents}
            shutterCount={shutterCount}
          />
        ) : permission?.granted ? (
          <CameraView
            ref={cameraRef}
            style={styles.cameraFill}
            facing={facing}
            mode={mode}
            // Photo flash fires at capture; for video, keep the torch on while recording.
            flash={flashEnabled ? "on" : "off"}
            enableTorch={flashEnabled && isRecording && facing === "back"}
          />
        ) : (
          <CameraPlaceholder
            variant="permission"
            onRequestPermission={requestPermission}
          />
        )}

        <View style={[styles.bottomBar, { paddingBottom: insets.bottom + 24 }]}>
          <View style={[styles.timerPill, !isRecording && styles.hidden]}>
            <View style={styles.recordDot} />
            <Text style={styles.timerText}>{formatDuration(elapsed)}</Text>
          </View>

          <View style={styles.controlsRow}>
            {/* While a video hold is in progress, the flash slot becomes the slide-to-lock target. */}
            {isVideoActive ? (
              <CameraLockTarget progress={lockProgress} locked={isLocked} />
            ) : (
              <CameraControlButton
                icon={flashEnabled ? "flash" : "flashOff"}
                accessibilityLabel={flashEnabled ? "Turn flash off" : "Turn flash on"}
                active={flashEnabled}
                disabled={!cameraAvailable}
                onPress={handleToggleFlash}
              />
            )}

            <View style={styles.shutterSlot}>
              <CameraButton
                onPress={handleTakePhoto}
                onHoldStart={handleHoldStart}
                onHoldEnd={handleHoldEnd}
                onLock={handleLock}
                onStopPress={handleStopPress}
                recording={isRecording}
                locked={isLocked}
                lockProgress={lockProgress}
                disabled={!cameraAvailable}
              />
            </View>

            <CameraControlButton
              icon="flipCamera"
              accessibilityLabel="Flip camera"
              disabled={!cameraAvailable || isVideoActive}
              onPress={handleFlipCamera}
            />
          </View>
        </View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "black",
  },
  cameraFill: {
    ...StyleSheet.absoluteFill,
  },
  bottomBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: "center",
    gap: 16,
  },
  controlsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 40,
  },
  // Sized to the recording shutter so the side buttons don't shift when it grows.
  shutterSlot: {
    width: 88,
    height: 88,
    justifyContent: "center",
    alignItems: "center",
  },
  timerPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
  },
  hidden: {
    opacity: 0,
  },
  recordDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#ff3b30",
  },
  timerText: {
    color: "white",
    fontSize: 15,
    fontVariant: ["tabular-nums"],
    fontWeight: "600",
  },
});

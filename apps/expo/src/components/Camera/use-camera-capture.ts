import {
  CameraView,
  useCameraPermissions,
  useMicrophonePermissions,
  type CameraMode,
  type CameraType,
} from "expo-camera";
import * as Device from "expo-device";
import * as Haptics from "expo-haptics";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSharedValue } from "react-native-reanimated";
import type { MockCameraEvent } from "./camera-placeholder";
import { deleteCachedFile, formatDuration, MAX_VIDEO_SECONDS } from "./capture-asset";
import type { ReviewMedia } from "./capture-review";

/**
 * Switching `mode` reconfigures the native capture session (Android rebinds
 * CameraX use cases, iOS adds the movie/audio outputs). Give it a moment
 * before calling `recordAsync`, otherwise the call can fail.
 */
const MODE_SWITCH_SETTLE_MS = 250;

/** Simulated shutter latency so the mock feels like a real capture. */
const MOCK_PHOTO_DELAY_MS = 150;
const MOCK_EVENT_LIMIT = 6;

/**
 * The capture state machine shared by the full-screen camera and the album upload
 * sheet: tap for a photo, hold for video, slide onto the lock to keep recording,
 * then hold the capture for review. Nothing is uploaded here; the caller saves
 * `pendingMedia` and then calls `clearPending`.
 *
 * The simulator has no camera hardware, so every capture is faked there with the
 * same controls and flow, so features can be tested end to end.
 */
export function useCameraCapture() {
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
  /** Last capture, shown until the user saves or discards it. */
  const [pendingMedia, setPendingMedia] = useState<ReviewMedia | null>(null);
  const [elapsed, setElapsed] = useState(0);

  /** True while the user's finger is down on the shutter after the hold delay. */
  const holdingRef = useRef(false);

  const isMock = !Device.isDevice;
  const cameraAvailable = isMock || !!permission?.granted;

  const [mockEvents, setMockEvents] = useState<MockCameraEvent[]>([]);
  /** Photos started; drives `ShutterFlash`. */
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
    return { uri: `mock://photo-${Date.now()}.jpg`, width: 1080, height: 1920 };
  }, [isMock]);

  const recordVideo = useCallback(async () => {
    if (!isMock) return cameraRef.current?.recordAsync({ maxDuration: MAX_VIDEO_SECONDS });
    return new Promise<{ uri: string }>((resolve) => {
      const finish = () => {
        clearTimeout(limit);
        mockStopRef.current = null;
        resolve({ uri: `mock://video-${Date.now()}.mov` });
      };
      // Same cap as the real recorder.
      const limit = setTimeout(finish, MAX_VIDEO_SECONDS * 1000);
      mockStopRef.current = finish;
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

  /** Capture finished → hold it for review. Nothing leaves the device until the caller saves. */
  const handleCaptured = useCallback(
    ({ type, uri, width, height }: { type: ReviewMedia["type"]; uri: string; width?: number; height?: number }) => {
      const capturedAt = Date.now();
      const durationMs = type === "video" ? capturedAt - recordingStartedAt.current : undefined;
      setPendingMedia({ type, uri, durationMs, facing, flash: flashEnabled, width, height, capturedAt });

      if (type === "photo") {
        logMockEvent(`📸 Photo captured${flashEnabled ? " (flash)" : ""}`);
      } else {
        logMockEvent(`🎥 Video recorded (${formatDuration(Math.round((durationMs ?? 0) / 1000))})`);
      }
    },
    [logMockEvent, flashEnabled, facing],
  );

  /** After a save: leave the file for the upload queue and go back to the live view. */
  const clearPending = useCallback(() => setPendingMedia(null), []);

  const discard = useCallback(() => {
    if (!pendingMedia) return;
    if (!isMock) deleteCachedFile(pendingMedia.uri);
    logMockEvent(`🗑 ${pendingMedia.type === "photo" ? "Photo" : "Video"} discarded`);
    setPendingMedia(null);
  }, [pendingMedia, isMock, logMockEvent]);

  const takePhoto = useCallback(async () => {
    if (!cameraAvailable || isCapturingPhoto || pendingMedia || mode !== "picture") return;
    // Processing the photo takes a moment, so acknowledge the tap now, not when the file is ready.
    setIsCapturingPhoto(true);
    setShutterCount((count) => count + 1);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const startedAt = Date.now();
    try {
      const photo = await takePicture();
      if (__DEV__) console.log(`[camera] photo ready in ${Date.now() - startedAt}ms`);
      if (photo) {
        handleCaptured({ type: "photo", uri: photo.uri, width: photo.width, height: photo.height });
      }
    } catch (error) {
      console.warn("[camera] takePictureAsync failed", error);
    } finally {
      setIsCapturingPhoto(false);
    }
  }, [cameraAvailable, isCapturingPhoto, pendingMedia, mode, takePicture, handleCaptured]);

  const holdStart = useCallback(async () => {
    if (!cameraAvailable || isCapturingPhoto || pendingMedia) return;
    holdingRef.current = true;

    if (!isMock && !micPermission?.granted) {
      const result = await requestMicPermission();
      // The permission prompt steals the touch, so don't auto-start after it.
      holdingRef.current = false;
      if (!result.granted) console.warn("[camera] microphone permission denied");
      return;
    }

    setMode("video");
  }, [cameraAvailable, isCapturingPhoto, pendingMedia, isMock, micPermission?.granted, requestMicPermission]);

  const holdEnd = useCallback(() => {
    if (!holdingRef.current) return;
    holdingRef.current = false;
    stopRecording();
  }, [stopRecording]);

  const lock = useCallback(() => {
    // Ignore if the hold was already abandoned (e.g. the mic prompt interrupted it).
    if (!holdingRef.current) return;
    setIsLocked(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    logMockEvent("🔒 Recording locked");
  }, [logMockEvent]);

  const stopPress = useCallback(() => {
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
    if (!isRecording) return;
    const startedAt = Date.now();
    const interval = setInterval(() => {
      setElapsed(Math.floor((Date.now() - startedAt) / 1000));
    }, 250);
    return () => {
      clearInterval(interval);
      setElapsed(0);
    };
  }, [isRecording]);

  // Never leave a recording running if the camera goes away.
  useEffect(() => {
    return () => {
      holdingRef.current = false;
      stopRecording();
    };
  }, [stopRecording]);

  const toggleFlash = useCallback(() => {
    const next = !flashEnabled;
    setFlashEnabled(next);
    logMockEvent(next ? "⚡️ Flash on" : "⚡️ Flash off");
  }, [flashEnabled, logMockEvent]);

  const flipCamera = useCallback(() => {
    const next = facing === "back" ? "front" : "back";
    setFacing(next);
    logMockEvent(`🔄 Switched to ${next} camera`);
  }, [facing, logMockEvent]);

  return {
    cameraRef,
    isMock,
    permission,
    requestPermission,
    cameraAvailable,
    facing,
    flipCamera,
    flashEnabled,
    toggleFlash,
    mode,
    isRecording,
    isLocked,
    lockProgress,
    isVideoActive: mode === "video" || isRecording,
    elapsed,
    pendingMedia,
    clearPending,
    discard,
    logMockEvent,
    mockEvents,
    shutterCount,
    /** Spread onto `CameraButton`. */
    shutter: {
      onPress: takePhoto,
      onHoldStart: holdStart,
      onHoldEnd: holdEnd,
      onLock: lock,
      onStopPress: stopPress,
      capturing: isCapturingPhoto,
      recording: isRecording,
      locked: isLocked,
      lockProgress,
      disabled: !cameraAvailable,
    },
  };
}

import {
  AlbumPickerSheet,
  CameraButton,
  CameraControlButton,
  CameraLockTarget,
  CameraPlaceholder,
  CaptureReview,
  UploadStatusPill,
  type UploadJobSummary,
  type MockCameraEvent,
  type ReviewMedia,
} from "@/src/components/Camera";
import {
  CameraView,
  useCameraPermissions,
  useMicrophonePermissions,
  type CameraMode,
  type CameraType,
} from "expo-camera";
import { toolbarIcon } from "@/src/components/PlatformIcon/toolbar-icon";
import { useMediaUpload, type UploadAsset } from "@/src/hooks/media/use-media-upload";
import { useUserAlbums } from "@/src/hooks/use-user-albums";
import { useMediaStore } from "@/src/store/useMediaStore";
import { EXTENSION_TO_MIME, MAX_SIZE } from "@/src/utils/mediaHelper";
import type { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import Constants from "expo-constants";
import * as Crypto from "expo-crypto";
import { File } from "expo-file-system";
import * as Haptics from "expo-haptics";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, BackHandler, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, FadeOut, ZoomIn, ZoomOut } from "react-native-reanimated";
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

/** Shutter row height (the recording shutter), used to keep the bar from jumping between modes. */
const CONTROLS_ROW_HEIGHT = 88;
const BOTTOM_BAR_GAP = 16;
/** Space below the safe-area top for the native header toolbar. */
const TOOLBAR_CLEARANCE = 60;

/** Matches the backend's Cloudflare Stream direct-upload limit (`maxDurationSeconds`). */
const MAX_VIDEO_SECONDS = 60;
/** Client mirror of the backend's `albumAllowsUploads` (archived/trashed/expired albums reject uploads). */
function albumAcceptsUploads(album: {
  status?: string;
  expiresAt?: number;
}): boolean {
  if (album.status === "archived" || album.status === "trashed") return false;
  if ((album as { isDeleted?: boolean }).isDeleted) return false;
  if (album.expiresAt !== undefined && Date.now() >= album.expiresAt) return false;
  return true;
}

function deleteCachedFile(uri: string) {
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch (error) {
    console.warn("[camera] failed to delete cached capture", error);
  }
}

/** Builds the upload payload for a reviewed capture, or returns an error message. */
function buildUploadAsset(media: ReviewMedia, isMock: boolean): UploadAsset | string {
  const name = media.uri.split("/").pop() ?? "";
  const dot = name.lastIndexOf(".");
  const extension = (dot >= 0 ? name.slice(dot + 1) : media.type === "photo" ? "jpg" : "mov").toLowerCase();
  const filename = dot >= 0 ? name.slice(0, dot) : name;
  const mimeType =
    EXTENSION_TO_MIME[extension] ?? (media.type === "photo" ? "image/jpeg" : "video/quicktime");
  const kind = media.type === "photo" ? "image" : "video";

  let size: number | undefined;
  if (!isMock) {
    const file = new File(media.uri);
    if (!file.exists) return "The capture is no longer on this device.";
    size = file.size ?? undefined;
    if (size && size > MAX_SIZE[kind]) {
      return `This ${kind} is too large to upload (max ${Math.round(MAX_SIZE[kind] / 1e6)} MB).`;
    }
  }

  return {
    assetId: Crypto.randomUUID(),
    uri: media.uri,
    filename: filename || `capture-${media.capturedAt}`,
    extension,
    mimeType,
    type: kind,
    width: media.width,
    height: media.height,
    duration: media.durationMs,
    size,
    dateTaken: new Date(media.capturedAt).toISOString(),
  };
}

/** Native bar items don't truncate custom labels well, so cap the album title. */
const ALBUM_LABEL_MAX_LENGTH = 18;
/** Albums listed directly in the toolbar menu; the rest live in the "More" sheet. */
const MENU_ALBUM_COUNT = 3;

function truncate(text: string, max: number) {
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

function formatDuration(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

export default function CameraScreen() {
  const insets = useSafeAreaInsets();
  /** Optional: open the camera pre-targeted at an album, e.g. `/camera?albumId=…`. */
  const { albumId: initialAlbumId } = useLocalSearchParams<{ albumId?: string }>();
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

  const { albums: allAlbums, status: albumsStatus, loadMore: loadMoreAlbums } = useUserAlbums();
  // Only albums that still accept uploads can be a destination.
  const albums = useMemo(() => allAlbums.filter(albumAcceptsUploads), [allAlbums]);
  const [selectedAlbumId, setSelectedAlbumId] = useState<string | undefined>(initialAlbumId);
  // Fall back to the most recently updated album (the query's sort order).
  const selectedAlbum = useMemo(
    () => albums.find((album) => album._id === selectedAlbumId) ?? albums[0],
    [albums, selectedAlbumId],
  );
  // The query is sorted by most recent activity.
  const recentAlbums = albums.slice(0, MENU_ALBUM_COUNT);
  const hasMoreAlbums =
    albums.length > MENU_ALBUM_COUNT || albumsStatus === "CanLoadMore";
  const [albumSheetOpen, setAlbumSheetOpen] = useState(false);

  const { enqueue, retry, dismiss } = useMediaUpload();
  // Upload status comes from the persistent queue, so it includes retries and survives remounts.
  const pendingUploads = useMediaStore((state) => state.pendingUploads);
  const uploadSummaries = useMemo<UploadJobSummary[]>(
    () =>
      Object.values(pendingUploads)
        .filter((job) => job.asset)
        .map((job) => ({
          id: job.assetId,
          albumTitle: job.albumTitle ?? "album",
          status: job.status,
          message: job.error,
        })),
    [pendingUploads],
  );
  const [isCapturingPhoto, setIsCapturingPhoto] = useState(false);
  /** Last capture, shown full-screen until the user saves or discards it. */
  const [pendingMedia, setPendingMedia] = useState<ReviewMedia | null>(null);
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

  /** Capture finished → hold it for review. Nothing leaves the device until Save. */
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

  const handleSave = useCallback(() => {
    if (!pendingMedia || !selectedAlbum) return;

    const asset = buildUploadAsset(pendingMedia, isMock);
    if (typeof asset === "string") {
      Alert.alert("Can't save", asset);
      return;
    }

    // Background upload with retries; the camera returns to live view immediately.
    enqueue(selectedAlbum._id, asset, {
      albumTitle: selectedAlbum.title,
      deleteFileOnSuccess: true,
      // The simulator has no real file; the queue fakes the network round trip
      // (still honoring real connectivity, so offline/retry can be tested).
      simulated: isMock,
    });

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    logMockEvent(`💾 ${pendingMedia.type === "photo" ? "Photo" : "Video"} saving → ${selectedAlbum.title}`);
    setPendingMedia(null);
  }, [pendingMedia, selectedAlbum, isMock, enqueue, logMockEvent]);

  const handleDiscard = useCallback(() => {
    if (!pendingMedia) return;
    if (!isMock) deleteCachedFile(pendingMedia.uri);
    logMockEvent(`🗑 ${pendingMedia.type === "photo" ? "Photo" : "Video"} discarded`);
    setPendingMedia(null);
  }, [pendingMedia, isMock, logMockEvent]);

  const handleSelectAlbum = (albumId: Id<"albums">, title: string) => {
    setSelectedAlbumId(albumId);
    logMockEvent(`📁 Saving to ${title}`);
  };

  const handleExit = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace("/(home)");
  }, []);

  const handleTakePhoto = useCallback(async () => {
    if (!cameraAvailable || isCapturingPhoto || pendingMedia || mode !== "picture") return;
    setIsCapturingPhoto(true);
    try {
      const photo = await takePicture();
      if (photo) {
        handleCaptured({ type: "photo", uri: photo.uri, width: photo.width, height: photo.height });
      }
    } catch (error) {
      console.warn("[camera] takePictureAsync failed", error);
    } finally {
      setIsCapturingPhoto(false);
    }
  }, [cameraAvailable, isCapturingPhoto, pendingMedia, mode, takePicture, handleCaptured]);

  const handleHoldStart = useCallback(async () => {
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
  const isReviewing = pendingMedia !== null;
  const bottomInset = insets.bottom + 24;

  // Android back mirrors the top-left toolbar button: Discard while reviewing, otherwise close.
  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (isReviewing) handleDiscard();
      else handleExit();
      return true;
    });
    return () => subscription.remove();
  }, [isReviewing, handleDiscard, handleExit]);

  return (
    <>
      <StatusBar style="light" />

      <Stack.Toolbar placement="left">
        {isReviewing ? (
          <Stack.Toolbar.Button
            key="discard"
            accessibilityLabel={`Discard ${pendingMedia.type}`}
            onPress={handleDiscard}
          >
            Discard
          </Stack.Toolbar.Button>
        ) : (
          <Stack.Toolbar.Button
            key="close"
            icon={toolbarIcon("close")}
            accessibilityLabel="Close camera"
            onPress={handleExit}
          />
        )}
      </Stack.Toolbar>

      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Menu
          title="Save to"
          accessibilityLabel={
            selectedAlbum ? `Saving to ${selectedAlbum.title}. Change album` : "Choose album"
          }
          // Switching mid-recording would make it unclear where the clip lands.
          disabled={isVideoActive || albumsStatus === "LoadingFirstPage"}
        >
          <Stack.Toolbar.Label>
            {albumsStatus === "LoadingFirstPage"
              ? "Loading…"
              : selectedAlbum
                ? truncate(selectedAlbum.title, ALBUM_LABEL_MAX_LENGTH)
                : "No album"}
          </Stack.Toolbar.Label>

          {recentAlbums.map((album) => (
            <Stack.Toolbar.MenuAction
              key={album._id}
              isOn={album._id === selectedAlbum?._id}
              onPress={() => handleSelectAlbum(album._id, album.title)}
            >
              {album.title}
            </Stack.Toolbar.MenuAction>
          ))}

          {hasMoreAlbums && (
            <Stack.Toolbar.MenuAction
              icon="ellipsis"
              onPress={() => setAlbumSheetOpen(true)}
            >
              More
            </Stack.Toolbar.MenuAction>
          )}

          {albumsStatus === "Exhausted" && albums.length === 0 && (
            <Stack.Toolbar.MenuAction
              icon="plus"
              onPress={() => router.push("/(home)/new-album")}
            >
              Create an album
            </Stack.Toolbar.MenuAction>
          )}
        </Stack.Toolbar.Menu>

        {/* Right of the album picker so it's clear the destination can still be changed before saving. */}
        <Stack.Toolbar.Button
          icon={toolbarIcon("checkmark")}
          variant="done"
          accessibilityLabel={selectedAlbum ? `Save to ${selectedAlbum.title}` : "Save"}
          hidden={!isReviewing}
          disabled={!selectedAlbum}
          onPress={handleSave}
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
            // Pause the sensor while reviewing; it resumes on save/discard.
            active={!isReviewing}
          />
        ) : (
          <CameraPlaceholder
            variant="permission"
            onRequestPermission={requestPermission}
          />
        )}

        {pendingMedia && (
          <CaptureReview
            // Remount per capture so playback state never carries over.
            key={pendingMedia.uri}
            media={pendingMedia}
            isMock={isMock}
            controlsStyle={{ bottom: bottomInset }}
          />
        )}

        <View
          style={[styles.uploadStatus, { top: insets.top + TOOLBAR_CLEARANCE }]}
          pointerEvents="box-none"
        >
          <UploadStatusPill
            jobs={uploadSummaries}
            onRetry={() => retry()}
            onDismissFailed={() => dismiss()}
          />
        </View>

        {/* box-none: let touches fall through the bar's empty space to the review scrubber beneath. */}
        <View style={[styles.bottomBar, { paddingBottom: bottomInset }]} pointerEvents="box-none">
          {!isReviewing && (
            <View style={[styles.timerPill, !isRecording && styles.hidden]} pointerEvents="none">
              <View style={styles.recordDot} />
              <Text style={styles.timerText}>{formatDuration(elapsed)}</Text>
            </View>
          )}

          {!isReviewing && (
            <View style={styles.controlsRow}>
              {/* While a video hold is in progress, the flash slot becomes the slide-to-lock target. */}
              <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(120)}>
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
              </Animated.View>

              <Animated.View
                key="shutter"
                style={styles.shutterSlot}
                entering={ZoomIn.duration(180)}
                exiting={ZoomOut.duration(120)}
              >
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
              </Animated.View>

              <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(120)}>
                <CameraControlButton
                  icon="flipCamera"
                  accessibilityLabel="Flip camera"
                  disabled={!cameraAvailable || isVideoActive}
                  onPress={handleFlipCamera}
                />
              </Animated.View>
            </View>
          )}
        </View>
      </View>

      <AlbumPickerSheet
        // Recording mid-pick would make it unclear where the clip lands.
        open={albumSheetOpen && !isVideoActive}
        albums={albums}
        selectedAlbumId={selectedAlbum?._id}
        canLoadMore={albumsStatus === "CanLoadMore"}
        isLoadingMore={albumsStatus === "LoadingMore"}
        onLoadMore={loadMoreAlbums}
        onPick={(album) => {
          handleSelectAlbum(album._id, album.title);
          setAlbumSheetOpen(false);
        }}
        onClose={() => setAlbumSheetOpen(false)}
      />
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
    gap: BOTTOM_BAR_GAP,
  },
  uploadStatus: {
    position: "absolute",
    left: 0,
    right: 0,
    alignItems: "center",
  },
  controlsRow: {
    height: CONTROLS_ROW_HEIGHT,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 40,
  },
  // Sized to the recording shutter so the side buttons don't shift when it grows.
  shutterSlot: {
    width: CONTROLS_ROW_HEIGHT,
    height: CONTROLS_ROW_HEIGHT,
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

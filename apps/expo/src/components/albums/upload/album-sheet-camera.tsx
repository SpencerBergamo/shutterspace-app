import {
  buildUploadAsset,
  CameraButton,
  CameraControlButton,
  CameraLockTarget,
  CameraPlaceholder,
  CaptureReview,
  formatDuration,
  ShutterFlash,
  UploadStatusPill,
  useCameraCapture,
  type UploadJobSummary,
} from "@/src/components/Camera";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { useMediaUpload } from "@/src/hooks/media/use-media-upload";
import { useMediaStore } from "@/src/store/useMediaStore";
import type { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import { CameraView } from "expo-camera";
import * as Haptics from "expo-haptics";
import { useEffect, useMemo, useRef, type ReactElement } from "react";
import { ActivityIndicator, Alert, Linking, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  ZoomIn,
  ZoomOut,
} from "react-native-reanimated";

interface SheetCameraOptions {
  albumId: Id<"albums">;
  albumTitle: string;
  /** The grid swapped for the camera. Off: nothing renders and the session stops. */
  active: boolean;
  /** Sheet content width, for the Add button. */
  width: number;
  /** Clearance under the controls, inside the sheet. */
  bottomInset: number;
  /** How much of the fixed-height content sits below the sheet's visible bottom (settled). */
  hiddenBelow: number;
  /** Back to the photo grid. */
  onClose: () => void;
}

const CONTROLS_ROW_HEIGHT = 88;
/** Room the controls take above `bottomInset`, for the review's playback bar. */
const CONTROLS_CLEARANCE = 72;

/**
 * The upload sheet's camera: it replaces the grid in the same sheet, at whatever
 * detent the sheet is at. Same capture rules as the full-screen camera (tap for a
 * photo, hold for video, slide to lock), but it always saves to this album and stays
 * live after each save, so you can keep shooting.
 *
 * It renders into two layers of the sheet, so it's a hook rather than a component:
 * `preview` fills the sheet's fixed-size content (the sheet clips it), and
 * `controls` is the sheet's bottom accessory, which follows the sheet's edge natively.
 */
export function useSheetCamera({
  albumId,
  albumTitle,
  active,
  width,
  bottomInset,
  hiddenBelow,
  onClose,
}: SheetCameraOptions): { preview: ReactElement | null; controls: ReactElement | null } {
  const { colors } = useAppTheme();
  const capture = useCameraCapture();
  const { cameraRef, isMock, permission, pendingMedia, isRecording, isVideoActive } = capture;
  const { enqueue, retry, dismiss } = useMediaUpload();

  // This album's uploads only: the sheet is about this album.
  const pendingUploads = useMediaStore((state) => state.pendingUploads);
  const uploadSummaries = useMemo<UploadJobSummary[]>(
    () =>
      Object.values(pendingUploads)
        .filter((job) => job.asset && job.albumId === albumId)
        .map((job) => ({
          id: job.assetId,
          albumTitle: job.albumTitle ?? albumTitle,
          status: job.status,
          message: job.error,
        })),
    [pendingUploads, albumId, albumTitle],
  );

  // Leaving the camera (back, or the sheet closing) stops a recording and throws
  // away an unsaved capture, like Discard.
  const leave = useRef({ stop: capture.shutter.onStopPress, discard: capture.discard });
  useEffect(() => {
    leave.current = { stop: capture.shutter.onStopPress, discard: capture.discard };
  }, [capture.shutter.onStopPress, capture.discard]);
  useEffect(() => {
    if (active) return;
    leave.current.stop();
    leave.current.discard();
  }, [active]);

  // The feed is screen-sized, but only the sheet's visible part shows: shift it up by
  // half the hidden part so the feed's center is the visible center, like a viewfinder.
  // It follows the settled detent, so it eases into place after a drag.
  const shift = useSharedValue(-hiddenBelow / 2);
  useEffect(() => {
    shift.value = withTiming(-hiddenBelow / 2, { duration: 250 });
  }, [hiddenBelow, shift]);
  const centered = useAnimatedStyle(() => ({ transform: [{ translateY: shift.value }] }));

  if (!active) return { preview: null, controls: null };

  const save = () => {
    if (!pendingMedia) return;
    const asset = buildUploadAsset(pendingMedia, isMock);
    if (typeof asset === "string") {
      Alert.alert("Can't add", asset);
      return;
    }
    enqueue(albumId, asset, { albumTitle, deleteFileOnSuccess: true, simulated: isMock });
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    capture.logMockEvent(`💾 ${pendingMedia.type === "photo" ? "Photo" : "Video"} saving → ${albumTitle}`);
    capture.clearPending();
  };

  const back = () => {
    if (isRecording) return;
    if (pendingMedia) capture.discard();
    else onClose();
  };

  let feed: ReactElement;
  if (isMock) {
    feed = (
      <CameraPlaceholder
        variant="simulator"
        facing={capture.facing}
        flashEnabled={capture.flashEnabled}
        isRecording={isRecording}
        events={capture.mockEvents}
      />
    );
  } else if (!permission) {
    feed = (
      <View style={[StyleSheet.absoluteFill, styles.centered]}>
        <ActivityIndicator color="white" />
      </View>
    );
  } else if (permission.granted) {
    feed = (
      <CameraView
        ref={cameraRef}
        style={StyleSheet.absoluteFill}
        facing={capture.facing}
        mirror={capture.facing === "front"}
        animateShutter={false}
        mode={capture.mode}
        flash={capture.flashEnabled ? "on" : "off"}
        enableTorch={capture.flashEnabled && isRecording && capture.facing === "back"}
        active={!pendingMedia}
      />
    );
  } else {
    feed = (
      <CameraPlaceholder
        variant="permission"
        onRequestPermission={() =>
          permission.canAskAgain ? void capture.requestPermission() : void Linking.openSettings()
        }
      />
    );
  }

  const preview = (
    <View style={styles.root} collapsable={false}>
      <Animated.View style={[StyleSheet.absoluteFill, centered]}>
        {feed}

        <ShutterFlash count={capture.shutterCount} />

        {pendingMedia ? (
          <CaptureReview
            key={pendingMedia.uri}
            media={pendingMedia}
            isMock={isMock}
            // This layer's bottom sits half the hidden part below the visible bottom.
            controlsStyle={{ bottom: hiddenBelow / 2 + bottomInset + CONTROLS_CLEARANCE }}
          />
        ) : null}
      </Animated.View>

      {/* Top row: back to the grid (or discard the capture), and this album's upload status. */}
      <View style={styles.topRow} pointerEvents="box-none">
        <CameraControlButton
          icon={pendingMedia ? "close" : "chevronLeft"}
          accessibilityLabel={pendingMedia ? `Discard ${pendingMedia.type}` : "Back to photos"}
          disabled={isRecording}
          onPress={back}
        />
        <View style={styles.status} pointerEvents="box-none">
          <UploadStatusPill jobs={uploadSummaries} onRetry={() => retry()} onDismissFailed={() => dismiss()} />
        </View>
      </View>
    </View>
  );

  const controls = pendingMedia ? (
    <View style={{ paddingBottom: bottomInset }}>
      <Pressable
        onPress={save}
        accessibilityRole="button"
        accessibilityLabel={`Add ${pendingMedia.type} to ${albumTitle}`}
        style={({ pressed }) => [
          styles.addButton,
          { width: width - 48, backgroundColor: colors.primary },
          pressed && { opacity: 0.85 },
        ]}
      >
        <Text style={styles.addText} numberOfLines={1}>
          Add to {albumTitle}
        </Text>
      </Pressable>
    </View>
  ) : (
    <View style={[styles.controls, { paddingBottom: bottomInset }]}>
      <View style={[styles.timerPill, !isRecording && styles.hidden]} pointerEvents="none">
        <View style={styles.recordDot} />
        <Text style={styles.timerText}>{formatDuration(capture.elapsed)}</Text>
      </View>

      <View style={styles.controlsRow}>
        <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(120)}>
          {isVideoActive ? (
            <CameraLockTarget progress={capture.lockProgress} locked={capture.isLocked} />
          ) : (
            <CameraControlButton
              icon={capture.flashEnabled ? "flash" : "flashOff"}
              accessibilityLabel={capture.flashEnabled ? "Turn flash off" : "Turn flash on"}
              active={capture.flashEnabled}
              disabled={!capture.cameraAvailable}
              onPress={capture.toggleFlash}
            />
          )}
        </Animated.View>

        <Animated.View style={styles.shutterSlot} entering={ZoomIn.duration(180)} exiting={ZoomOut.duration(120)}>
          <CameraButton {...capture.shutter} />
        </Animated.View>

        <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(120)}>
          <CameraControlButton
            icon="flipCamera"
            accessibilityLabel="Flip camera"
            disabled={!capture.cameraAvailable || isVideoActive}
            onPress={capture.flipCamera}
          />
        </Animated.View>
      </View>
    </View>
  );

  return { preview, controls };
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "black",
  },
  centered: {
    alignItems: "center",
    justifyContent: "center",
  },
  topRow: {
    position: "absolute",
    top: 20,
    left: 16,
    right: 16,
    flexDirection: "row",
    alignItems: "center",
  },
  status: {
    flex: 1,
    alignItems: "center",
    // Balance the back button so the pill sits on the sheet's center line.
    marginRight: 44,
  },
  controls: {
    alignItems: "center",
    gap: 12,
  },
  controlsRow: {
    height: CONTROLS_ROW_HEIGHT,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 40,
  },
  shutterSlot: {
    width: CONTROLS_ROW_HEIGHT,
    height: CONTROLS_ROW_HEIGHT,
    justifyContent: "center",
    alignItems: "center",
  },
  addButton: {
    paddingVertical: 15,
    borderRadius: 26,
    alignItems: "center",
  },
  addText: {
    color: "white",
    fontSize: 17,
    fontWeight: "600",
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

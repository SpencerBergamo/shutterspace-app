import {
  buildUploadAsset,
  CameraButton,
  CameraControlButton,
  CameraLockTarget,
  CameraPlaceholder,
  CaptureReview,
  CONTROLS_ROW_GAP,
  formatDuration,
  SHUTTER_SIZE,
  UploadStatusPill,
  useCameraCapture,
  type UploadJobSummary,
} from "@/src/components/Camera";
import { CameraView } from "expo-camera";
import { toolbarIcon } from "@/src/components/PlatformIcon/toolbar-icon";
import { useMediaUpload } from "@/src/hooks/media/use-media-upload";
import { useUserAlbums } from "@/src/hooks/use-user-albums";
import { useMediaStore } from "@/src/store/useMediaStore";
import type { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import * as Haptics from "expo-haptics";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, BackHandler, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, FadeOut, ZoomIn, ZoomOut } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const BOTTOM_BAR_GAP = 16;
/** Space below the safe-area top for the native header toolbar. */
const TOOLBAR_CLEARANCE = 60;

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

/** Native bar items don't truncate custom labels well, so cap the album title. */
const ALBUM_LABEL_MAX_LENGTH = 18;

function truncate(text: string, max: number) {
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

export default function CameraScreen() {
  const insets = useSafeAreaInsets();
  /** Optional: open the camera pre-targeted at an album, e.g. `/camera?albumId=…`. */
  const { albumId: initialAlbumId } = useLocalSearchParams<{ albumId?: string }>();
  const capture = useCameraCapture();
  const {
    cameraRef,
    isMock,
    permission,
    requestPermission,
    cameraAvailable,
    facing,
    flashEnabled,
    mode,
    isRecording,
    isLocked,
    lockProgress,
    isVideoActive,
    elapsed,
    pendingMedia,
    logMockEvent,
  } = capture;

  const { albums: allAlbums, status: albumsStatus, loadMore: loadMoreAlbums } = useUserAlbums();
  // Only albums that still accept uploads can be a destination.
  const albums = useMemo(() => allAlbums.filter(albumAcceptsUploads), [allAlbums]);
  const [selectedAlbumId, setSelectedAlbumId] = useState<string | undefined>(initialAlbumId);
  // Fall back to the most recently updated album (the query's sort order).
  const selectedAlbum = useMemo(
    () => albums.find((album) => album._id === selectedAlbumId) ?? albums[0],
    [albums, selectedAlbumId],
  );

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
    capture.clearPending();
  }, [pendingMedia, selectedAlbum, isMock, enqueue, logMockEvent, capture]);

  const handleDiscard = capture.discard;

  const handleSelectAlbum = (albumId: Id<"albums">, title: string) => {
    setSelectedAlbumId(albumId);
    logMockEvent(`📁 Saving to ${title}`);
  };

  const handleExit = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace("/(home)");
  }, []);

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

          {albums.map((album) => (
            <Stack.Toolbar.MenuAction
              key={album._id}
              isOn={album._id === selectedAlbum?._id}
              onPress={() => handleSelectAlbum(album._id, album.title)}
            >
              {album.title}
            </Stack.Toolbar.MenuAction>
          ))}

          {albumsStatus === "CanLoadMore" && (
            <Stack.Toolbar.MenuAction icon="ellipsis" onPress={loadMoreAlbums}>
              Show more albums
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
            events={capture.mockEvents}
            shutterCount={capture.shutterCount}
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
                    onPress={capture.toggleFlash}
                  />
                )}
              </Animated.View>

              <Animated.View
                key="shutter"
                style={styles.shutterSlot}
                entering={ZoomIn.duration(180)}
                exiting={ZoomOut.duration(120)}
              >
                <CameraButton {...capture.shutter} />
              </Animated.View>

              <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(120)}>
                <CameraControlButton
                  icon="flipCamera"
                  accessibilityLabel="Flip camera"
                  disabled={!cameraAvailable || isVideoActive}
                  onPress={capture.flipCamera}
                />
              </Animated.View>
            </View>
          )}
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
    gap: BOTTOM_BAR_GAP,
  },
  uploadStatus: {
    position: "absolute",
    left: 0,
    right: 0,
    alignItems: "center",
  },
  controlsRow: {
    // The recording shutter's size, so the bar doesn't jump between modes.
    height: SHUTTER_SIZE,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    // Must match the shutter's slide-to-lock distance (LOCK_TRAVEL).
    gap: CONTROLS_ROW_GAP,
  },
  // Sized to the recording shutter so the side buttons don't shift when it grows.
  shutterSlot: {
    width: SHUTTER_SIZE,
    height: SHUTTER_SIZE,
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

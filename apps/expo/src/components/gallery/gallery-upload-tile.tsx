import { useAppTheme } from "@/src/context/AppThemeContext";
import PlatformIcon from "@/src/components/PlatformIcon/platform-icon";
import { useMediaUpload } from "@/src/hooks/media/use-media-upload";
import { OFFLINE_REASON } from "@/src/lib/uploads/upload-queue";
import { useUploadProgress } from "@/src/lib/uploads/upload-progress";
import { useMediaStore, type PendingUpload } from "@/src/store/useMediaStore";
import { Image } from "expo-image";
import { getThumbnailAsync } from "expo-video-thumbnails";
import { memo, useEffect, useState } from "react";
import { GalleryVideoBadge } from "./gallery-video-badge";
import { UploadProgressRing } from "./upload-progress-ring";
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from "react-native";

interface GalleryUploadTileProps {
  upload: PendingUpload;
}

/** Local preview for an image, or a frame grabbed from a local video. */
function useLocalPreview(upload: PendingUpload): string | undefined {
  const [videoFrame, setVideoFrame] = useState<string>();
  const isLocalFile = upload.uri.startsWith("file:") && !upload.simulated;

  useEffect(() => {
    if (upload.type !== "video" || !isLocalFile) return;
    let cancelled = false;
    getThumbnailAsync(upload.uri, { time: 0, quality: 0.5 })
      .then(({ uri }) => !cancelled && setVideoFrame(uri))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [upload.type, upload.uri, isLocalFile]);

  if (!isLocalFile) return undefined;
  return upload.type === "image" ? upload.uri : videoFrame;
}

/**
 * Grid cell for an upload that hasn't landed as committed media yet. Shows the local
 * file immediately, with an overlay for progress / waiting / failure. Swapped for the real
 * `GalleryTile` once the `media` row arrives (same `assetId`).
 */
function GalleryUploadTileComponent({ upload }: GalleryUploadTileProps) {
  const { colors } = useAppTheme();
  const { retry, dismiss } = useMediaUpload();
  const preview = useLocalPreview(upload);
  const percent = useUploadProgress(upload.assetId);
  // At 100% the file is sent but not in the album yet: back to the spinner.
  const showPercent = percent !== undefined && percent < 100;

  const failed = upload.status === "error";
  const offline = upload.status === "waiting" && upload.error === OFFLINE_REASON;

  const handlePress = () => {
    if (!failed) return;
    Alert.alert("Upload failed", upload.error ?? "This item couldn't be uploaded.", [
      { text: "Remove", style: "destructive", onPress: () => dismiss([upload.assetId]) },
      { text: "Retry", onPress: () => retry([upload.assetId]) },
    ]);
  };

  return (
    <Pressable
      testID="gallery-upload-tile"
      onPress={handlePress}
      disabled={!failed}
      accessibilityRole={failed ? "button" : undefined}
      accessibilityLabel={
        failed ? "Upload failed. Tap for options" : offline ? "Waiting for connection" : "Uploading"
      }
      accessibilityValue={showPercent && !failed ? { min: 0, max: 100, now: percent } : undefined}
      style={[styles.container, { backgroundColor: colors.placeholder }]}
    >
      {preview ? (
        <Image source={{ uri: preview }} style={styles.image} contentFit="cover" />
      ) : (
        <PlatformIcon name={upload.type === "video" ? "play" : "camera"} size={22} color={colors.caption} />
      )}

      {upload.status !== "success" && (
        <View style={[styles.overlay, failed && styles.overlayFailed]} pointerEvents="none">
          {failed ? (
            <PlatformIcon name="cancel" size={26} color="white" />
          ) : showPercent ? (
            <UploadProgressRing percent={percent} dimmed={upload.status === "waiting"} />
          ) : (
            <ActivityIndicator size="small" color={offline ? "rgba(255,255,255,0.6)" : "white"} />
          )}
        </View>
      )}

      {upload.type === "video" ? <GalleryVideoBadge durationMs={upload.duration} /> : null}
    </Pressable>
  );
}

export const GalleryUploadTile = memo(GalleryUploadTileComponent);

const styles = StyleSheet.create({
  // Matches GalleryTile so cells line up and the hand-off doesn't shift layout.
  container: {
    width: "100%",
    height: "100%",
    justifyContent: "center",
    alignItems: "center",
    overflow: "hidden",
  },
  image: {
    ...StyleSheet.absoluteFill,
  },
  overlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(0, 0, 0, 0.35)",
  },
  overlayFailed: {
    backgroundColor: "rgba(255, 59, 48, 0.55)",
  },
});

/**
 * A grid cell for one queued upload, by id. Subscribes to just that entry, so an
 * upload moving through its stages re-renders this tile and nothing else. Renders
 * nothing once the entry is gone (the committed media takes its place).
 */
export const GalleryUploadCell = memo(function GalleryUploadCell({ assetId }: { assetId: string }) {
  const upload = useMediaStore((state) => state.pendingUploads[assetId]);
  return upload ? <GalleryUploadTile upload={upload} /> : null;
});

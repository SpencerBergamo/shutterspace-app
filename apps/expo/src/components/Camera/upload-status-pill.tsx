import PlatformIcon from "@/src/components/PlatformIcon/platform-icon";
import { OFFLINE_REASON } from "@/src/lib/uploads/upload-queue";
import type { UploadStatus } from "@/src/store/useMediaStore";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInUp, FadeOutUp } from "react-native-reanimated";
import { GlassSurface } from "./camera-control-button";

export interface UploadJobSummary {
  id: string;
  albumTitle: string;
  status: UploadStatus;
  /** Last error / wait reason from the upload queue. */
  message?: string;
}

interface UploadStatusPillProps {
  jobs: UploadJobSummary[];
  onRetry: () => void;
  onDismissFailed: () => void;
}

/**
 * Background upload status from the upload queue.
 * Priority: failed (needs action) → waiting (offline / retry backoff) → uploading → saved.
 */
export default function UploadStatusPill({ jobs, onRetry, onDismissFailed }: UploadStatusPillProps) {
  const failed = jobs.filter((job) => job.status === "error");
  const waiting = jobs.filter((job) => job.status === "waiting");
  const uploading = jobs.filter((job) => job.status === "uploading");
  const saved = jobs.filter((job) => job.status === "success");

  let content: React.ReactNode = null;
  let key = "idle";

  if (failed.length > 0) {
    key = "failed";
    content = (
      <>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Retry failed uploads"
          onPress={onRetry}
          style={styles.row}
        >
          <Text style={[styles.text, styles.error]} numberOfLines={1}>
            {failed.length > 1
              ? `Couldn't save ${failed.length} items`
              : `Couldn't save to ${failed[0].albumTitle}`}
          </Text>
          <Text style={styles.action}>Retry</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dismiss failed uploads"
          onPress={onDismissFailed}
          hitSlop={10}
        >
          <PlatformIcon name="close" size={14} color="rgba(255,255,255,0.7)" />
        </Pressable>
      </>
    );
  } else if (waiting.length > 0) {
    key = "waiting";
    const offline = waiting.some((job) => job.message === OFFLINE_REASON);
    content = (
      <View style={styles.row}>
        <ActivityIndicator size="small" color="rgba(255,255,255,0.7)" />
        <Text style={styles.text} numberOfLines={1}>
          {offline
            ? `Offline · ${waiting.length + uploading.length} waiting to upload`
            : "Connection interrupted · Retrying…"}
        </Text>
      </View>
    );
  } else if (uploading.length > 0) {
    key = "uploading";
    content = (
      <View style={styles.row}>
        <ActivityIndicator size="small" color="white" />
        <Text style={styles.text} numberOfLines={1}>
          {uploading.length > 1
            ? `Saving ${uploading.length} items…`
            : `Saving to ${uploading[0].albumTitle}…`}
        </Text>
      </View>
    );
  } else if (saved.length > 0) {
    key = "saved";
    content = (
      <View style={styles.row}>
        <PlatformIcon name="checkmark" size={14} color="white" />
        <Text style={styles.text} numberOfLines={1}>
          Saved to {saved[saved.length - 1].albumTitle}
        </Text>
      </View>
    );
  }

  if (!content) return null;

  return (
    <Animated.View
      key={key}
      entering={FadeInUp.duration(180)}
      exiting={FadeOutUp.duration(150)}
      style={styles.wrapper}
      accessibilityLiveRegion="polite"
    >
      <GlassSurface style={styles.pill}>{content}</GlassSurface>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignSelf: "center",
    maxWidth: "90%",
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexShrink: 1,
  },
  text: {
    color: "white",
    fontSize: 14,
    fontWeight: "600",
    flexShrink: 1,
  },
  error: {
    color: "#FF9F99",
  },
  action: {
    color: "white",
    fontSize: 14,
    fontWeight: "700",
    textDecorationLine: "underline",
  },
});

import { api } from "@shutterspace/backend/convex/_generated/api";
import type { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import type { Media } from "@shutterspace/backend/types/Media";
import { useAction, useMutation } from "convex/react";
import { ConvexError } from "convex/values";
import { File, Paths } from "expo-file-system";
import * as Haptics from "expo-haptics";
import { Asset, requestPermissionsAsync } from "expo-media-library";
import { useCallback, useState } from "react";
import { Alert, Linking } from "react-native";

export function errorMessage(error: unknown): string {
    return error instanceof ConvexError ? String(error.data) : "Please try again.";
}

/** Download and Flag, for the media viewer's ••• menu. */
export function useMediaActions(albumId: Id<"albums">) {
    const getDeliveryUrls = useAction(api.mediaDelivery.getMediaDeliveryUrls);
    const reportMedia = useMutation(api.reports.reportMedia);
    const [downloading, setDownloading] = useState(false);

    /** Saves the original image to Photos. Videos aren't downloadable yet (Stream only serves HLS). */
    const download = useCallback(
        async (media: Media) => {
            if (media.identifier.type !== "image" || downloading) return;

            const permission = await requestPermissionsAsync(true);
            if (!permission.granted) {
                Alert.alert(
                    "Allow Photos Access",
                    "Shutterspace needs permission to save photos to your library.",
                    [
                        { text: "Not Now", style: "cancel" },
                        { text: "Open Settings", onPress: () => void Linking.openSettings() },
                    ],
                );
                return;
            }

            setDownloading(true);
            const extension = media.identifier.imageId.split(".").pop() ?? "jpg";
            const target = new File(Paths.cache, `download-${media._id}.${extension}`);
            try {
                const [entry] = await getDeliveryUrls({ albumId, mediaIds: [media._id], imageVariant: "full" });
                if (!entry) throw new Error("No download URL");
                if (target.exists) target.delete();
                const file = await File.downloadFileAsync(entry.url, target);
                await Asset.create(file.uri);
                void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                Alert.alert("Saved to Photos");
            } catch (error) {
                console.error("Download failed:", error);
                Alert.alert("Couldn't save photo", errorMessage(error));
            } finally {
                if (target.exists) target.delete();
                setDownloading(false);
            }
        },
        [albumId, downloading, getDeliveryUrls],
    );

    const report = useCallback(
        (media: Media, kindLabel: string) => {
            Alert.alert(
                `Flag ${kindLabel}?`,
                `This reports the ${kindLabel.toLowerCase()} as inappropriate.`,
                [
                    { text: "Cancel", style: "cancel" },
                    {
                        text: "Flag",
                        style: "destructive",
                        onPress: () => {
                            reportMedia({ mediaId: media._id })
                                .then(() => Alert.alert("Thanks for flagging this"))
                                .catch((error: unknown) =>
                                    Alert.alert(`Couldn't flag ${kindLabel.toLowerCase()}`, errorMessage(error)),
                                );
                        },
                    },
                ],
            );
        },
        [reportMedia],
    );

    return { download, downloading, report };
}

import { useMediaUpload } from "@/src/hooks/media/use-media-upload";
import { useUploadedAssetKeys } from "@/src/hooks/media/use-uploaded-asset-keys";
import { formatSizeLimit, MAX_VIDEO_SECONDS, validateAssets } from "@/src/utils/mediaHelper";
import type { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import * as ImagePicker from "expo-image-picker";
import { useCallback } from "react";
import { Alert } from "react-native";

/**
 * The upload fallback without photo-library access: the system picker (it can't
 * mark what's already uploaded), then a duplicate check on what came back, matched
 * on `assetId` like the upload sheet.
 */
export function useSystemPickerUpload(albumId: Id<"albums">, albumTitle: string | undefined) {
    const { uploadFromPicker } = useMediaUpload();
    const keys = useUploadedAssetKeys(albumId);

    return useCallback(async () => {
        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ["images", "videos"],
            allowsMultipleSelection: true,
            selectionLimit: 0,
            quality: 1,
            exif: true,
        });
        if (result.canceled) return;

        const { valid, invalid } = await validateAssets(result.assets);
        const isDuplicate = (assetId: string) => keys.uploaded.has(assetId) || keys.inFlight.has(assetId);
        const duplicates = valid.filter((asset) => isDuplicate(asset.assetId));
        const fresh = valid.filter((asset) => !isDuplicate(asset.assetId));

        const finish = () => {
            if (fresh.length) uploadFromPicker(albumId, fresh, { albumTitle });
            if (invalid.length) {
                Alert.alert(
                    invalid.length === 1 ? "1 item couldn't be added" : `${invalid.length} items couldn't be added`,
                    `Only photos (up to ${formatSizeLimit("image")}) and videos (up to ${MAX_VIDEO_SECONDS / 60} minutes and ${formatSizeLimit("video")}) in JPEG, PNG, HEIC, MP4 or MOV can be added.`,
                );
            }
        };

        if (!duplicates.length) return finish();
        const which = duplicates.length === 1 ? "1 of these is" : `${duplicates.length} of these are`;
        Alert.alert(
            fresh.length ? `${which} already in this album` : "Already in this album",
            fresh.length
                ? `They'll be skipped. The other ${fresh.length} will be added.`
                : "You've already added everything you picked.",
            fresh.length
                ? [
                    { text: "Cancel", style: "cancel" },
                    { text: `Add ${fresh.length}`, onPress: finish },
                ]
                : [{ text: "OK" }],
        );
    }, [albumId, albumTitle, keys, uploadFromPicker]);
}

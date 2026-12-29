import type { UploadAsset } from "@/src/lib/uploads/types";
import {
    baseFilename,
    EXTENSION_TO_MIME,
    formatSizeLimit,
    isAllowedExtension,
    isVideoTooLong,
    MAX_SIZE,
    MAX_VIDEO_SECONDS,
} from "@/src/utils/mediaHelper";
import * as Crypto from "expo-crypto";
import { File, Paths } from "expo-file-system";
import { Asset, MediaType } from "expo-media-library";

/**
 * The key an upload is stored under (`media.assetId`), from an `expo-media-library`
 * id. iOS ids are `ph://<localIdentifier>`; expo-image-picker reports the bare
 * localIdentifier, and existing rows hold that, so drop the scheme. Android ids
 * (MediaStore content URIs) are used as they are.
 */
export function libraryAssetKey(id: string): string {
    return id.startsWith("ph://") ? id.slice("ph://".length) : id;
}

export type PreparedLibraryAsset =
    | { ok: true; asset: UploadAsset }
    | { ok: false; id: string; filename?: string; reason: string; /** Underlying error, for diagnostics. */ detail?: string };

/**
 * Resolves a photo-library asset to a local file and shapes it for the upload queue,
 * with the same type and size rules as the image picker path (`validateAssets`).
 * On iOS this may download the original from iCloud first.
 *
 * The file is copied into the app's cache and the returned `uri` is that copy: the
 * library's own file sits outside the app's sandbox, and access to it isn't
 * guaranteed to last until the queue gets to it. The caller owns the copy (enqueue
 * with `deleteFileOnSuccess`, or `discardPreparedAsset`).
 */
export async function prepareLibraryAsset(id: string): Promise<PreparedLibraryAsset> {
    try {
        const info = await new Asset(id).getInfo();
        const type = info.mediaType === MediaType.VIDEO ? "video" : info.mediaType === MediaType.IMAGE ? "image" : null;
        if (!type) return { ok: false, id, filename: info.filename, reason: "Only photos and videos can be added." };

        const extension = (info.filename.split(".").pop() ?? info.uri.split(".").pop() ?? "").toLowerCase();
        if (!isAllowedExtension(extension)) {
            return { ok: false, id, filename: info.filename, reason: `.${extension} files aren't supported.` };
        }

        const file = new File(info.uri).info();
        const size = file.size ?? undefined;
        if (!file.exists || !size) return { ok: false, id, filename: info.filename, reason: "The file couldn't be read." };
        if (size > MAX_SIZE[type]) {
            const reason = `Larger than the ${formatSizeLimit(type)} limit for ${type}s.`;
            return { ok: false, id, filename: info.filename, reason };
        }
        if (type === "video" && isVideoTooLong(info.duration)) {
            const reason = `Videos can be up to ${MAX_VIDEO_SECONDS / 60} minutes long.`;
            return { ok: false, id, filename: info.filename, reason };
        }

        const uriExtension = info.uri.match(/\.(\w+)(?:[?#].*)?$/)?.[1] ?? extension;
        const copy = new File(Paths.cache, `upload-${Crypto.randomUUID()}.${uriExtension}`);
        await new File(info.uri).copy(copy);

        return {
            ok: true,
            asset: {
                assetId: libraryAssetKey(info.id),
                uri: copy.uri,
                filename: baseFilename(info.filename),
                extension,
                mimeType: EXTENSION_TO_MIME[extension],
                type,
                width: info.width,
                height: info.height,
                // expo-media-library reports milliseconds, the app-wide unit.
                duration: info.duration ?? undefined,
                size,
                dateTaken: info.creationTime != null ? new Date(info.creationTime).toISOString() : undefined,
            },
        };
    } catch (error) {
        console.warn("Couldn't prepare library asset", id, error);
        return {
            ok: false,
            id,
            reason: "The file couldn't be read.",
            detail: error instanceof Error ? error.message : String(error),
        };
    }
}

/** Deletes the cache copy of a prepared asset that won't be enqueued. */
export function discardPreparedAsset(asset: UploadAsset) {
    try {
        const file = new File(asset.uri);
        if (file.exists) file.delete();
    } catch (error) {
        console.warn("Couldn't delete prepared upload copy", error);
    }
}

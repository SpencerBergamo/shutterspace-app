import * as Crypto from 'expo-crypto';
import { File } from 'expo-file-system';
import { ImagePickerAsset } from 'expo-image-picker';

type MimeType =
    | 'video/mp4'
    | 'video/quicktime'
    | 'video/mov'
    | 'image/jpeg'
    | 'image/jpg'
    | 'image/png'
    | 'image/heic';

type Extensions =
    | 'mp4'
    | 'mov'
    | 'quicktime'
    | 'jpeg'
    | 'jpg'
    | 'png'
    | 'heic';

const ALLOWED_EXTENSIONS = new Set<Extensions>([
    'mp4',
    'mov',
    'quicktime',
    'jpeg',
    'jpg',
    'png',
    'heic',
]);

export function isAllowedExtension(extension: string): extension is Extensions {
    return ALLOWED_EXTENSIONS.has(extension as Extensions);
}

/** Base name without its extension: "IMG_0001.HEIC" → "IMG_0001". */
export function baseFilename(name: string): string {
    const dot = name.lastIndexOf('.');
    return dot > 0 ? name.slice(0, dot) : name;
}

export const EXTENSION_TO_MIME: Record<string, MimeType> = {
    mp4: 'video/mp4',
    mov: 'video/quicktime',
    quicktime: 'video/quicktime',
    jpeg: 'image/jpeg',
    jpg: 'image/jpg',
    png: 'image/png',
    heic: 'image/heic',
};

export const MAX_SIZE = {
    video: 3e+9, // 3GB
    image: 1e+7, // 10MB
};

/** Longest video users may upload. Matches `MAX_VIDEO_SECONDS` in the backend's uploadPolicy.ts. */
export const MAX_VIDEO_SECONDS = 300;

/** "10 MB", "3 GB". */
export function formatSizeLimit(type: 'image' | 'video'): string {
    const bytes = MAX_SIZE[type];
    return bytes >= 1e9 ? `${bytes / 1e9} GB` : `${Math.round(bytes / 1e6)} MB`;
}

/** Whether a video is over the length limit. A fraction of a second over still counts as 5:00. */
export function isVideoTooLong(durationMs: number | null | undefined): boolean {
    return !!durationMs && durationMs >= (MAX_VIDEO_SECONDS + 1) * 1000;
}

export interface ValidatedAsset extends ImagePickerAsset {
    assetId: string;
    filename: string;
    extension: string;
    mimeType: string;
    type: 'image' | 'video';
    size?: number;
    creationTime?: number;
};

export interface InvalidAsset {
    uri: string;
    assetId: string;
}

export async function validateAssets(assets: ImagePickerAsset[]): Promise<{ valid: ValidatedAsset[], invalid: InvalidAsset[] }> {
    let invalid: InvalidAsset[] = [];
    let valid: ValidatedAsset[] = [];

    for (const asset of assets) {
        const fileInfo = new File(asset.uri).info();
        if (!fileInfo.exists) {
            invalid.push({
                uri: asset.uri,
                assetId: asset.assetId ?? 'unknown',
            });
            console.error(`File does not exist: ${asset.uri}`);
            continue;
        }

        const assetId = asset.assetId ?? Crypto.randomUUID();
        // The picker's copy lives in the cache under a random UUID name, so prefer the
        // library's own name ("IMG_0001.HEIC"), which the album shows and dedupe can use.
        const filename = asset.fileName
            ? baseFilename(asset.fileName)
            : fileInfo.uri?.split('/').pop()?.split('.').shift() ?? assetId;
        const type = asset.type === 'video' ? 'video' : 'image';
        const extension = fileInfo.uri?.split('.').pop()?.toLowerCase() ?? asset.uri.split('.').pop()?.toLowerCase();
        if (!extension || !ALLOWED_EXTENSIONS.has(extension as Extensions)) {
            invalid.push({
                uri: asset.uri,
                assetId: asset.assetId ?? 'unknown',
            });
            console.error(`Invalid extension: ${extension}`);
            continue;
        }

        const creationTime = fileInfo.creationTime;
        const mimeType = asset.mimeType ?? EXTENSION_TO_MIME[extension as Extensions];
        const size = asset.fileSize ?? fileInfo.size;

        if (!size || size > MAX_SIZE[type]) {
            invalid.push({
                uri: asset.uri,
                assetId: asset.assetId ?? 'unknown',
            });
            console.error(`Invalid size: ${size}`);
            continue;
        }

        if (type === 'video' && isVideoTooLong(asset.duration)) {
            invalid.push({
                uri: asset.uri,
                assetId: asset.assetId ?? 'unknown',
            });
            continue;
        }

        const validatedAsset: ValidatedAsset = {
            uri: asset.uri,
            width: asset.width,
            height: asset.height,
            duration: asset.duration,
            assetId,
            filename,
            extension,
            mimeType,
            type,
            size,
            creationTime,
        };

        valid.push(validatedAsset);
    }

    return { valid, invalid };
}

export const formatDuration = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
}
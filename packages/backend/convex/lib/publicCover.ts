import { Doc, Id } from "../_generated/dataModel";
import {
    AlbumCover,
    coverCacheKey,
    coverObjectKey,
    CUSTOM_COVER_IMAGE_ID,
    galleryObjectKey,
    isCustomCoverObject,
    isValidObjectId,
    isValidThumbnailId,
} from "./albumCover";
import { getEffectiveStatus } from "./albumLifecycle";
import { IMAGE_TYPES, THUMBNAIL_CONTENT_TYPE } from "./uploadPolicy";

/**
 * Issue #13: album covers served from the public `covers` R2 bucket.
 *
 * Whenever an album's cover changes the backend copies the cover image into the
 * bucket under a fresh, unguessable key and stores that key on the album. Clients
 * build the URL themselves (no Convex call) and can cache it forever, because a
 * new cover always gets a new key. Pure helpers only: no Convex runtime here.
 */

/** Public R2 bucket holding album covers (served at `PUBLIC_COVERS_BASE_URL`). */
export const COVERS_BUCKET = "covers";
/** Custom domain of the `covers` bucket. Clients build `${base}/${publicCoverKey}`. */
export const PUBLIC_COVERS_BASE_URL = "https://covers.shutterspace.app";
/** A key never serves different bytes, so the object can be cached indefinitely. */
export const PUBLIC_COVER_CACHE_CONTROL = "public, max-age=31536000, immutable";

/** Content types we'll ever write to the public bucket, by key extension. */
const PUBLIC_COVER_EXTENSIONS: Record<string, string> = {
    jpg: "image/jpeg",
    png: "image/png",
    heic: "image/heic",
    heif: "image/heif",
    webp: "image/webp",
};

/** Bucket prefix owning every public cover object of an album (purged with it). */
export function publicCoverPrefix(albumId: Id<"albums"> | string): string {
    return `covers/${albumId}/`;
}

/**
 * `covers/{albumId}/{random}.{ext}`. `random` must be unguessable (a v4 uuid),
 * since anyone holding the URL can read the object.
 */
export function publicCoverObjectKey(
    albumId: Id<"albums"> | string,
    random: string,
    extension: string,
): string {
    const key = `${publicCoverPrefix(albumId)}${random}.${extension}`;
    if (!isValidPublicCoverKey(key, albumId)) throw new Error("Invalid public cover key");
    return key;
}

const PUBLIC_COVER_KEY_RE = /^covers\/([A-Za-z0-9]{1,64})\/([A-Za-z0-9-]{32,64})\.([a-z]{3,4})$/;

/**
 * True for keys this module mints: our prefix, a long random id (at least 32 chars,
 * so a uuid), and an image extension. Optionally pinned to one album.
 */
export function isValidPublicCoverKey(key: string, albumId?: Id<"albums"> | string): boolean {
    const match = PUBLIC_COVER_KEY_RE.exec(key);
    if (!match) return false;
    if (albumId !== undefined && match[1] !== albumId) return false;
    return match[3] in PUBLIC_COVER_EXTENSIONS;
}

/** Content type for a public cover key (from its extension), or null if not an image key. */
export function publicCoverContentType(key: string): string | null {
    const match = PUBLIC_COVER_KEY_RE.exec(key);
    if (!match) return null;
    return PUBLIC_COVER_EXTENSIONS[match[3]] ?? null;
}

/** Public URL for a stored key, or null when the key isn't one we mint. */
export function publicCoverUrl(key: string | undefined | null): string | null {
    if (!key || !isValidPublicCoverKey(key)) return null;
    return `${PUBLIC_COVERS_BASE_URL}/${key}`;
}

/** Where the bytes of the public copy come from. */
export type PublicCoverSource =
    | {
        type: "r2";
        /** Key in the private `uploads` bucket. */
        sourceKey: string;
        /** Content type written to the public object (always an image type). */
        contentType: string;
        /** Extension of the public key, matching `contentType`. */
        extension: string;
        variant: "custom" | "thumbnail" | "original";
    }
    | { type: "stream"; videoUid: string };

/** Image extension → (normalized extension, content type), or null for non-images. */
function imageTypeForObjectId(objectId: string): { extension: string; contentType: string } | null {
    const ext = objectId.slice(objectId.lastIndexOf(".") + 1).toLowerCase();
    const contentType = IMAGE_TYPES[ext];
    if (!contentType) return null;
    const extension = ext === "jpeg" ? "jpg" : ext;
    if (!(extension in PUBLIC_COVER_EXTENSIONS)) return null;
    return { extension, contentType };
}

/**
 * Pick the bytes to publish for a cover: the custom `cover.jpg`, else the gallery
 * image's ~400px thumbnail when its row has one, else the original. Videos use the
 * Stream poster. Returns null when nothing safe can be published.
 */
export function selectPublicCoverSource(
    albumId: Id<"albums">,
    cover: AlbumCover | null | undefined,
    media: Pick<Doc<"media">, "albumId" | "identifier" | "thumbId"> | null | undefined,
): PublicCoverSource | null {
    if (!cover) return null;

    if (cover.type === "video") {
        return { type: "stream", videoUid: cover.videoUid };
    }

    if (cover.imageId === CUSTOM_COVER_IMAGE_ID) {
        return {
            type: "r2",
            sourceKey: coverObjectKey(albumId),
            contentType: "image/jpeg",
            extension: "jpg",
            variant: "custom",
        };
    }

    if (!isValidObjectId(cover.imageId)) return null;

    if (
        media &&
        media.albumId === albumId &&
        media.identifier.type === "image" &&
        media.identifier.imageId === cover.imageId &&
        media.thumbId &&
        isValidThumbnailId(cover.imageId, media.thumbId)
    ) {
        return {
            type: "r2",
            sourceKey: galleryObjectKey(albumId, media.thumbId),
            contentType: THUMBNAIL_CONTENT_TYPE,
            extension: "jpg",
            variant: "thumbnail",
        };
    }

    const type = imageTypeForObjectId(cover.imageId);
    if (!type) return null;
    return {
        type: "r2",
        sourceKey: galleryObjectKey(albumId, cover.imageId),
        ...type,
        variant: "original",
    };
}

/**
 * Whether a cover change needs a new public copy. Same source → nothing to do;
 * `force` is for the custom cover, whose `cover.jpg` is overwritten in place.
 */
export function coverSourceChanged(
    previous: AlbumCover | null | undefined,
    next: AlbumCover | null | undefined,
    force = false,
): boolean {
    if (force) return true;
    if (!previous || !next) return !!previous !== !!next;
    // Ignore a gallery link being added/removed on a custom cover: same bytes.
    if (isCustomCoverObject(previous) && isCustomCoverObject(next)) {
        return previous.width !== next.width ||
            previous.height !== next.height ||
            previous.size !== next.size;
    }
    return coverCacheKey(previous) !== coverCacheKey(next);
}

type PublicCoverState = Pick<Doc<"albums">, "cover" | "publicCoverKey" | "publicCoverRevision" | "status" | "isDeleted">;

/** The revision a copy job belongs to; albums from before #13 are revision 0. */
export function currentPublicCoverRevision(album: Pick<Doc<"albums">, "publicCoverRevision">): number {
    return album.publicCoverRevision ?? 0;
}

/**
 * Race guard: a finished copy may only be stored if no cover change happened since
 * it was scheduled (same revision) and no other job for that revision already won.
 * Otherwise the caller deletes its own copy.
 */
export function shouldApplyPublicCover(album: PublicCoverState | null, revision: number): boolean {
    if (!album || !album.cover) return false;
    if (getEffectiveStatus(album as Doc<"albums">) === "trashed") return false;
    if (currentPublicCoverRevision(album) !== revision) return false;
    return album.publicCoverKey === undefined;
}

/** Backfill: albums with a cover but no public copy yet (trashed albums are skipped). */
export function needsPublicCoverBackfill(album: PublicCoverState): boolean {
    if (!album.cover || album.publicCoverKey) return false;
    return getEffectiveStatus(album as Doc<"albums">) !== "trashed";
}

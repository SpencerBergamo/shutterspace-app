import { Id } from "../convex/_generated/dataModel";

export type MimeType =
    | 'video/mp4'
    | 'video/quicktime'
    | 'video/mov'
    | 'image/jpeg'
    | 'image/png'
    | 'image/heic';

export type Extensions =
    | 'mp4'
    | 'mov'
    | 'quicktime'
    | 'jpeg'
    | 'png'
    | 'heic';

/** Longest caption `mediaDetails.setCaption` accepts, after trimming. */
export const MAX_CAPTION_LENGTH = 500;

export type MediaStatus = 'pending' | 'ready' | 'error';

export type Media = {
    _id: Id<'media'>; // the filename of the asset
    _creationTime: number;
    albumId: Id<'albums'>;
    createdBy: Id<'profiles'>;
    assetId: string;
    filename: string;
    identifier: MediaIdentifier;
    size?: number;
    /** Grid thumbnail object id (images uploaded since #11); absent on videos and legacy rows. */
    thumbId?: string;
    thumbSize?: number;
    /** Long-edge limit the thumbnail was made at; absent on ~400px ones from older app builds. */
    thumbMaxEdge?: number;
    // ADR-0002: epoch ms preferred; string allowed during dual-write window.
    dateTaken?: number | string;
    location?: {
        lat: number;
        lng: number;
        name?: string;
        address?: string;
    },
    /** @deprecated Soft-delete flag; filtered until dropLegacyAlbumLifecycleFields. */
    isDeleted?: boolean;
    status: MediaStatus;
    /** Why a video failed (Stream's reason code); only with status `error`. */
    errorCode?: string;
    /** Set by the uploader or the album's Host; shown in the viewer instead of the date. */
    caption?: string;
}

export type MediaIdentifier = {
    type: 'image';
    imageId: string;
    width: number;
    height: number;
} | {
    type: 'video';
    videoUid: string;
    duration: number;
    width?: number;
    height?: number;
}


export interface PrepareUploadResult {
    uploadUrl: string;
    identifier: MediaIdentifier;
};


/**
 * How an album's gallery is ordered or filtered (`media.paginateMedia`'s `view`).
 * - recents: newest added first (the default)
 * - oldest: oldest added first
 * - captured: newest captured first; items without a capture date come last
 * - mine: the caller's own uploads, newest added first
 */
export const MEDIA_VIEWS = ['recents', 'oldest', 'captured', 'mine'] as const;
export type MediaView = typeof MEDIA_VIEWS[number];

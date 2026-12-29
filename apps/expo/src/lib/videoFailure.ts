import type { Media } from "@shutterspace/backend/types/Media";

/** Why a video failed, in words. Codes are Cloudflare Stream's `errorReasonCode`, plus our own. */
export function videoFailureMessage(media: Pick<Media, "errorCode">): string {
    switch (media.errorCode) {
        case "ERR_DURATION_EXCEED_CONSTRAINT":
            return "This video is longer than the limit. Delete it, then upload a shorter one.";
        case "ERR_DURATION_TOO_SHORT":
            return "This video is too short to process. Delete it, then upload a longer one.";
        case "ERR_NON_VIDEO":
        case "ERR_MALFORMED_VIDEO":
            return "This file is damaged or isn't a supported video. Delete it, then upload a different file.";
        case "ERR_NOT_FOUND":
            return "This video didn't finish uploading. Delete it, then upload it again.";
        default:
            return "Something went wrong while processing this video. Delete it, then upload it again.";
    }
}

import { THUMBNAIL_LONG_EDGE } from "./uploads/thumbnail";
import { viewerRendition } from "./viewerRendition";

const image = { type: "image" as const, imageId: "a.jpg", width: 3024, height: 4032 };

describe("viewerRendition", () => {
    it("reuses the grid's file for photos with a 1200px thumbnail", () => {
        expect(viewerRendition({ identifier: image, thumbId: "a-thumb.jpg", thumbMaxEdge: THUMBNAIL_LONG_EDGE }))
            .toEqual({ variant: "grid", previewWithThumbnail: false });
    });

    it("previews a small legacy thumbnail, then loads the original", () => {
        const legacy = { variant: "viewer", previewWithThumbnail: true };
        expect(viewerRendition({ identifier: image, thumbId: "a-thumb.jpg", thumbMaxEdge: 400 })).toEqual(legacy);
        expect(viewerRendition({ identifier: image, thumbId: "a-thumb.jpg" })).toEqual(legacy);
    });

    it("reuses the grid's original for photos without a thumbnail", () => {
        expect(viewerRendition({ identifier: image })).toEqual({ variant: "grid", previewWithThumbnail: false });
    });

    it("keeps the full-size poster for videos", () => {
        expect(viewerRendition({ identifier: { type: "video", videoUid: "u", duration: 1 } }))
            .toEqual({ variant: "viewer", previewWithThumbnail: false });
    });
});

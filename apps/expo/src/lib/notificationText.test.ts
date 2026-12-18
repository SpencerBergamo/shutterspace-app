import type { InboxNotification } from "@shutterspace/backend/types/Notification";
import type { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import type { Media } from "@shutterspace/backend/types/Media";
import { actorRuns, notificationHref, notificationText } from "./notificationText";

const sam = { _id: "p_sam" as Id<"profiles">, nickname: "Sam" };
const kai = { _id: "p_kai" as Id<"profiles">, nickname: "Kai" };

function make(overrides: Partial<InboxNotification>): InboxNotification {
    return {
        _id: "n1" as Id<"notifications">,
        kind: "comment",
        updatedAt: 0,
        actors: [sam],
        actorCount: 1,
        itemCount: 1,
        album: { _id: "a1" as Id<"albums">, title: "Lake Trip" },
        ...overrides,
    };
}

const media = { _id: "m1" } as Media;

describe("actorRuns", () => {
    it("names one, two, or the first and a count of the rest", () => {
        expect(actorRuns(make({}))).toEqual([{ text: "Sam", strong: true }]);
        expect(actorRuns(make({ actors: [sam, kai], actorCount: 2 })).map((r) => r.text).join("")).toBe("Sam and Kai");
        expect(actorRuns(make({ actors: [sam, kai], actorCount: 4 })).map((r) => r.text).join("")).toBe("Sam and 3 others");
    });

    it("falls back to Someone when every actor's account is gone", () => {
        expect(actorRuns(make({ actors: [], actorCount: 1 }))).toEqual([{ text: "Someone", strong: true }]);
    });
});

describe("notificationText", () => {
    it("quotes comments and replies", () => {
        expect(notificationText(make({ kind: "comment", preview: "So good" }))).toBe("Sam commented on your photo: “So good”");
        expect(notificationText(make({ kind: "reply", preview: "Agreed" }))).toBe("Sam replied to your comment: “Agreed”");
    });

    it("groups reactions with the latest emoji", () => {
        expect(notificationText(make({ kind: "reaction", preview: "❤️", actors: [sam, kai], actorCount: 3 })))
            .toBe("Sam and 2 others reacted ❤️ to your photo");
    });

    it("counts photos added", () => {
        expect(notificationText(make({ kind: "media_added" }))).toBe("Sam added a photo to Lake Trip");
        expect(notificationText(make({ kind: "media_added", itemCount: 12 }))).toBe("Sam added 12 photos to Lake Trip");
    });

    it("describes membership and lifecycle events", () => {
        expect(notificationText(make({ kind: "member_joined", actors: [sam, kai], actorCount: 2 }))).toBe("Sam and Kai joined Lake Trip");
        expect(notificationText(make({ kind: "added_to_album" }))).toBe("Sam added you to Lake Trip");
        expect(notificationText(make({ kind: "album_restored" }))).toBe("Sam restored Lake Trip");
        expect(notificationText(make({ kind: "album_archived", actors: [], actorCount: 0 })))
            .toBe("Lake Trip was archived. You can still view and save its photos.");
        expect(notificationText(make({ kind: "album_trashed" }))).toBe("Sam deleted Lake Trip.");
        expect(notificationText(make({ kind: "album_trashed", album: { _id: "a1" as Id<"albums">, title: "Lake Trip", deletionScheduledAt: new Date(2027, 0, 17).getTime() } })))
            .toMatch(/^Sam deleted Lake Trip\. Save your photos by January 17/);
    });
});

describe("notificationHref", () => {
    it("opens comment activity on the photo with comments up", () => {
        expect(notificationHref(make({ kind: "comment", media }))).toBe("/(home)/album/a1/media/m1?comments=1");
        expect(notificationHref(make({ kind: "reply", media }))).toBe("/(home)/album/a1/media/m1?comments=1");
    });

    it("opens reactions on the photo, and everything else on the album", () => {
        expect(notificationHref(make({ kind: "reaction", media }))).toBe("/(home)/album/a1/media/m1");
        expect(notificationHref(make({ kind: "media_added", media }))).toBe("/(home)/album/a1");
        expect(notificationHref(make({ kind: "comment" }))).toBe("/(home)/album/a1");
    });
});

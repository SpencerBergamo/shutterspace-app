import { formatAlbumDate } from "@/src/utils/formatters";
import type { InboxNotification } from "@shutterspace/backend/types/Notification";

/** A run of notification text; `strong` runs (names, album titles) render bold. */
export interface TextRun {
    text: string;
    strong?: boolean;
}

function plural(count: number, one: string, many: string = `${one}s`): string {
    return count === 1 ? one : many;
}

/** "Sam", "Sam and Kai", "Sam and 3 others"; "Someone" when every actor's account is gone. */
export function actorRuns(n: Pick<InboxNotification, "actors" | "actorCount">): TextRun[] {
    const [first, second] = n.actors;
    if (!first) return [{ text: "Someone", strong: true }];
    if (n.actorCount <= 1) return [{ text: first.nickname, strong: true }];
    if (n.actorCount === 2 && second) {
        return [{ text: first.nickname, strong: true }, { text: " and " }, { text: second.nickname, strong: true }];
    }
    const others = n.actorCount - 1;
    return [{ text: first.nickname, strong: true }, { text: ` and ${others} ${plural(others, "other")}` }];
}

function quoted(text: string | undefined): TextRun[] {
    return text ? [{ text: `: “${text}”` }] : [];
}

/** What an inbox row says, as runs for nested `<Text>`. */
export function notificationRuns(n: InboxNotification): TextRun[] {
    const who = actorRuns(n);
    const album: TextRun = { text: n.album.title, strong: true };

    switch (n.kind) {
        case "comment":
            return [...who, { text: " commented on your photo" }, ...quoted(n.preview)];
        case "reply":
            return [...who, { text: " replied to your comment" }, ...quoted(n.preview)];
        case "reaction":
            return [...who, { text: ` reacted ${n.preview ? `${n.preview} ` : ""}to your photo` }];
        case "media_added": {
            const count = n.itemCount === 1 ? "a photo" : `${n.itemCount} photos`;
            return [...who, { text: ` added ${count} to ` }, album];
        }
        case "member_joined":
            return [...who, { text: " joined " }, album];
        case "added_to_album":
            return [...who, { text: " added you to " }, album];
        case "album_trashed": {
            const until = n.album.deletionScheduledAt;
            return [
                ...who,
                { text: " deleted " },
                album,
                { text: until ? `. Save your photos by ${formatAlbumDate(until)}.` : "." },
            ];
        }
        case "album_restored":
            return [...who, { text: " restored " }, album];
        case "album_archived":
            return [album, { text: " was archived. You can still view and save its photos." }];
    }
}

/** The same text, flattened (for accessibility labels). */
export function notificationText(n: InboxNotification): string {
    return notificationRuns(n).map((run) => run.text).join("");
}

/** Where tapping a row goes: the photo (with comments up for comment activity), else the album. */
export function notificationHref(n: InboxNotification): string {
    if (n.media && (n.kind === "comment" || n.kind === "reply")) {
        return `/(home)/album/${n.album._id}/media/${n.media._id}?comments=1`;
    }
    if (n.media && n.kind === "reaction") return `/(home)/album/${n.album._id}/media/${n.media._id}`;
    return `/(home)/album/${n.album._id}`;
}

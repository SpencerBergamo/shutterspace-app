import { parseInviteInput } from "./inviteCode";

/** Share codes: 8 alphanumerics today; older ones were 6 and could include `-` / `_`. */
const SHARE_CODE_PATTERN = /^[A-Za-z0-9_-]{4,32}$/;

/** Opens `(home)/shareId/[code]` in the app (universal link), or the website's install page. */
export function shareProfileUrl(code: string): string {
    return `https://shutterspace.app/shareId/${encodeURIComponent(code)}`;
}

export type ScannedCode =
    | { kind: "friend"; code: string }
    | { kind: "invite"; code: string };

/**
 * What a scanned QR code points at: someone's friend link
 * (`shutterspace.app/shareId/{code}` or `shutterspace://shareId/{code}`) or an
 * album invite link. Anything else, including bare codes, is null: a QR from
 * elsewhere shouldn't be mistaken for one of ours.
 */
export function parseScannedCode(data: string): ScannedCode | null {
    const text = data.trim();

    const friend = text.match(/^(?:https?:\/\/(?:www\.)?shutterspace\.app|shutterspace:\/)\/shareId\/([^/?#\s]+)\/?(?:[?#].*)?$/i);
    if (friend) {
        const code = safeDecode(friend[1]);
        return SHARE_CODE_PATTERN.test(code) ? { kind: "friend", code } : null;
    }

    if (/^(?:https?:\/\/(?:www\.)?shutterspace\.app|shutterspace:\/)\/invite\//i.test(text)) {
        const code = parseInviteInput(text);
        return code ? { kind: "invite", code } : null;
    }

    return null;
}

function safeDecode(value: string): string {
    try {
        return decodeURIComponent(value);
    } catch {
        return value;
    }
}

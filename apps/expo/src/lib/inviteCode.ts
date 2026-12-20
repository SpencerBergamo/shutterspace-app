/** Invite codes are short alphanumeric strings (6 today; older albums used 10). */
const CODE_PATTERN = /^[A-Za-z0-9_-]{4,32}$/;

/**
 * Pulls an invite code out of whatever someone pasted or typed: a raw code, an
 * `https://shutterspace.app/invite/{code}` link (with or without the scheme,
 * query string or trailing slash), or a `shutterspace://invite/{code}` link.
 * Returns null when nothing usable is found.
 */
export function parseInviteInput(input: string): string | null {
    const text = input.trim();
    if (!text) return null;

    const linkMatch = text.match(/(?:^|[/\s])invite\/([^/?#\s]+)/i);
    if (linkMatch) {
        const code = safeDecode(linkMatch[1]);
        return CODE_PATTERN.test(code) ? code : null;
    }

    // Anything else with a slash or a scheme is a link we don't understand.
    if (/[/:]/.test(text)) return null;
    return CODE_PATTERN.test(text) ? text : null;
}

function safeDecode(value: string): string {
    try {
        return decodeURIComponent(value);
    } catch {
        return value;
    }
}

const INVITE_BASE_URL = "https://shutterspace.app/invite/";

/** The universal link for an album invite code; opens `(home)/invite/[code]`. */
export function albumInviteUrl(code: string): string {
    return `${INVITE_BASE_URL}${encodeURIComponent(code)}`;
}

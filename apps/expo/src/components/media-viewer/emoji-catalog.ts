import groups from "unicode-emoji-json/data-by-group.json";

export interface EmojiEntry {
    emoji: string;
    /** Lowercase CLDR name, for search ("smiling face with heart-eyes"). */
    name: string;
}

export interface EmojiGroup {
    title: string;
    emojis: EmojiEntry[];
}

/**
 * Newest emoji version we offer. Older phones and desktop fonts draw anything newer as
 * an empty box (Emoji 15.0 is iOS 16.4 / Android 14), so newer ones wait.
 */
const MAX_EMOJI_VERSION = 15.0;

let catalog: EmojiGroup[] | undefined;

/** Every emoji we offer, by Unicode group in the standard order. Built on first use. */
export function emojiCatalog(): EmojiGroup[] {
    catalog ??= groups
        .map((group) => ({
            title: group.name,
            emojis: group.emojis
                .filter((e) => Number(e.emoji_version) <= MAX_EMOJI_VERSION)
                .map((e) => ({ emoji: e.emoji, name: e.name.toLowerCase() })),
        }))
        .filter((group) => group.emojis.length > 0);
    return catalog;
}

/** Emoji whose name contains every word of `query` (case-insensitive), in catalog order. */
export function searchEmoji(query: string): EmojiEntry[] {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length === 0) return [];
    return emojiCatalog()
        .flatMap((group) => group.emojis)
        .filter((entry) => words.every((word) => entry.name.includes(word)));
}

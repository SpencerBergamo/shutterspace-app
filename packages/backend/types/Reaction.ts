/** The reaction a single tap on the heart sends. */
export const LIKE_EMOJI = "❤️";

/** The quick reactions offered when the heart is held, in order; "+" opens every other emoji. */
export const QUICK_REACTIONS = [LIKE_EMOJI, "😂", "😮", "😢", "🔥", "👏"] as const;

/** Longer than any standard emoji sequence (family and subdivision-flag sequences run to ~14 UTF-16 units). */
const MAX_EMOJI_LENGTH = 32;

// Built on first use: the `v` flag needs a recent engine (Convex and Node have it; Hermes may not,
// and the app only imports this file for the constants above).
let rgiEmoji: RegExp | undefined;

/**
 * Whether `value` is exactly one standard (RGI) emoji, skin tones, ZWJ sequences and flags
 * included. Validated by `reactions.setReaction`.
 */
export function isReactionEmoji(value: string): boolean {
    if (value.length === 0 || value.length > MAX_EMOJI_LENGTH) return false;
    rgiEmoji ??= new RegExp("^\\p{RGI_Emoji}$", "v");
    return rgiEmoji.test(value);
}

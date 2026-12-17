/** The emoji a member can react to media with, in menu order. Validated by `reactions.setReaction`. */
export const REACTION_EMOJIS = ["❤️", "😂", "😮", "😢", "🔥", "👏"] as const;

export type ReactionEmoji = (typeof REACTION_EMOJIS)[number];

export function isReactionEmoji(value: string): value is ReactionEmoji {
    return (REACTION_EMOJIS as readonly string[]).includes(value);
}

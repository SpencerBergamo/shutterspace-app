import type { api } from "@shutterspace/backend/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";

export type ReactionSummary = NonNullable<FunctionReturnType<typeof api.mediaDetails.getMediaDetails>>["reactions"];

/** The reaction summary after the caller sets `emoji` (or clears it with null); for optimistic updates. */
export function applyReaction(summary: ReactionSummary, emoji: string | null): ReactionSummary {
    let counts = summary.counts.map((c) => ({ ...c }));
    let total = summary.total;
    if (summary.mine) {
        counts = counts
            .map((c) => (c.emoji === summary.mine ? { ...c, count: c.count - 1 } : c))
            .filter((c) => c.count > 0);
        total--;
    }
    if (emoji) {
        const existing = counts.find((c) => c.emoji === emoji);
        if (existing) existing.count++;
        else counts.push({ emoji, count: 1 });
        total++;
    }
    counts.sort((a, b) => b.count - a.count);
    return { counts, total, mine: emoji };
}

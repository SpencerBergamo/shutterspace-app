import { isReactionEmoji, QUICK_REACTIONS } from "@shutterspace/backend/types/Reaction";
import { emojiCatalog, searchEmoji } from "./emoji-catalog";

describe("emojiCatalog", () => {
    it("offers every standard group, and only emoji the server accepts", () => {
        const catalog = emojiCatalog();
        expect(catalog.map((g) => g.title)).toEqual([
            "Smileys & Emotion",
            "People & Body",
            "Animals & Nature",
            "Food & Drink",
            "Travel & Places",
            "Activities",
            "Objects",
            "Symbols",
            "Flags",
        ]);
        const all = catalog.flatMap((g) => g.emojis.map((e) => e.emoji));
        expect(all.length).toBeGreaterThan(1500);
        expect(all.filter((emoji) => !isReactionEmoji(emoji))).toEqual([]);
        for (const quick of QUICK_REACTIONS) expect(all).toContain(quick);
    });
});

describe("searchEmoji", () => {
    it("matches every word of the query against names", () => {
        expect(searchEmoji("heart eyes").map((e) => e.emoji)).toContain("😍");
        expect(searchEmoji("  ")).toEqual([]);
        expect(searchEmoji("zzzz")).toEqual([]);
    });
});

import { applyReaction } from "./reactions";

describe("applyReaction (optimistic reaction update)", () => {
    const summary = {
        counts: [
            { emoji: "❤️", count: 2 },
            { emoji: "🔥", count: 1 },
        ],
        total: 3,
        mine: null as string | null,
    };

    it("adds a first reaction", () => {
        expect(applyReaction(summary, "🔥")).toEqual({
            counts: [
                { emoji: "❤️", count: 2 },
                { emoji: "🔥", count: 2 },
            ],
            total: 4,
            mine: "🔥",
        });
    });

    it("switches a reaction without double counting", () => {
        expect(applyReaction({ ...summary, mine: "🔥" }, "😂")).toEqual({
            counts: [
                { emoji: "❤️", count: 2 },
                { emoji: "😂", count: 1 },
            ],
            total: 3,
            mine: "😂",
        });
    });

    it("removes a reaction", () => {
        expect(applyReaction({ ...summary, mine: "❤️" }, null)).toEqual({
            counts: [
                { emoji: "❤️", count: 1 },
                { emoji: "🔥", count: 1 },
            ],
            total: 2,
            mine: null,
        });
    });
});

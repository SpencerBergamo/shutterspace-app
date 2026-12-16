import { countLabel, threadComments, type MediaComment } from "./comment-thread";

const comment = (id: string, createdAt: number, parentCommentId?: string): MediaComment =>
    ({
        _id: id,
        text: id,
        createdAt,
        parentCommentId,
        author: null,
        canDelete: false,
    }) as MediaComment;

describe("threadComments", () => {
    it("puts each reply right under its parent, in time order", () => {
        const rows = threadComments([
            comment("a", 1),
            comment("b", 2),
            comment("a1", 3, "a"),
            comment("b1", 4, "b"),
            comment("a2", 5, "a"),
        ]);
        expect(rows.map((r) => [r.comment._id, r.isReply])).toEqual([
            ["a", false],
            ["a1", true],
            ["a2", true],
            ["b", false],
            ["b1", true],
        ]);
    });

    it("drops replies whose parent is gone", () => {
        const rows = threadComments([comment("a", 1), comment("orphan", 2, "deleted")]);
        expect(rows.map((r) => r.comment._id)).toEqual(["a"]);
    });

    it("handles no comments", () => {
        expect(threadComments([])).toEqual([]);
    });
});

describe("countLabel", () => {
    it("pluralizes and hides zero", () => {
        expect(countLabel(0, "like")).toBe("");
        expect(countLabel(1, "like")).toBe("1 like");
        expect(countLabel(3, "comment")).toBe("3 comments");
    });
});

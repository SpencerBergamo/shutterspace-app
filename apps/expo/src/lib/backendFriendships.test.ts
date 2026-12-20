/**
 * Friendship state rules from the Convex backend (no Convex runtime needed).
 */
import { connectionFor, pickFriendship } from "@shutterspace/backend/convex/lib/friendships";
import type { Doc, Id } from "@shutterspace/backend/convex/_generated/dataModel";

const me = "me" as Id<"profiles">;
const them = "them" as Id<"profiles">;

type Row = Pick<Doc<"friendships">, "senderId" | "status" | "updatedAt">;
const row = (status: Row["status"], senderId = me, updatedAt = 1): Row => ({ senderId, status, updatedAt });

describe("connectionFor", () => {
    it.each([
        ["no row", null, "none"],
        ["accepted", row("accepted"), "friends"],
        ["blocked", row("blocked", them), "unavailable"],
        ["rejected (removed or declined)", row("rejected"), "none"],
        ["pending, sent by me", row("pending", me), "outgoing"],
        ["pending, sent by them", row("pending", them), "incoming"],
    ] as const)("%s → %s", (_label, friendship, expected) => {
        expect(connectionFor(friendship, me)).toBe(expected);
    });
});

describe("pickFriendship", () => {
    it("returns null for no rows", () => {
        expect(pickFriendship([])).toBeNull();
    });

    it("lets a block win over everything else", () => {
        const picked = pickFriendship([row("accepted", me, 9), row("blocked", them, 1), row("pending", me, 5)]);
        expect(picked?.status).toBe("blocked");
    });

    it("prefers an accepted friendship over a stale request or a removal", () => {
        expect(pickFriendship([row("rejected", me, 9), row("accepted", them, 1)])?.status).toBe("accepted");
        expect(pickFriendship([row("pending", me, 9), row("accepted", them, 1)])?.status).toBe("accepted");
    });

    it("breaks ties by most recent change", () => {
        const picked = pickFriendship([row("pending", me, 1), row("pending", them, 2)]);
        expect(picked?.senderId).toBe(them);
    });
});

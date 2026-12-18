/**
 * Inbox grouping helpers (`convex/lib/notifications`): how a grouped row tracks
 * its actors, and which memberships count as the album's roster.
 */
import { isActiveMembership, MAX_TRACKED_ACTORS, withActor } from "@shutterspace/backend/convex/lib/notifications";
import type { Id } from "@shutterspace/backend/convex/_generated/dataModel";

const id = (n: string) => n as Id<"profiles">;

describe("withActor", () => {
    it("puts the latest actor first without duplicating them", () => {
        expect(withActor([id("a"), id("b")], id("c"))).toEqual(["c", "a", "b"]);
        expect(withActor([id("a"), id("b"), id("c")], id("b"))).toEqual(["b", "a", "c"]);
    });

    it("caps how many actors a row remembers", () => {
        const many = Array.from({ length: MAX_TRACKED_ACTORS }, (_, i) => id(`p${i}`));
        const next = withActor(many, id("new"));
        expect(next).toHaveLength(MAX_TRACKED_ACTORS);
        expect(next[0]).toBe("new");
        expect(next).not.toContain(`p${MAX_TRACKED_ACTORS - 1}`);
    });
});

describe("isActiveMembership", () => {
    it("counts active and legacy (status-less) members, not pending ones", () => {
        expect(isActiveMembership({ role: "member", status: "active" })).toBe(true);
        expect(isActiveMembership({ role: "moderator", status: undefined })).toBe(true);
        expect(isActiveMembership({ role: "member", status: "pending" })).toBe(false);
        expect(isActiveMembership({ role: "pending", status: undefined })).toBe(false);
    });
});

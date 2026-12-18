import type { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import type { RosterEntry } from "@shutterspace/backend/types/Album";
import { memberActions } from "./member-actions";

function entry(overrides: Partial<RosterEntry>): RosterEntry {
    return { profileId: "p1" as Id<"profiles">, role: "member", status: "active", nickname: "Sam", ...overrides };
}

const member = entry({});
const moderator = entry({ role: "moderator" });
const host = entry({ role: "host" });
const request = entry({ status: "pending" });

describe("memberActions", () => {
    it("lets the Host promote, demote and remove anyone but themselves", () => {
        expect(memberActions("host", member, false, false)).toEqual(["promote", "remove"]);
        expect(memberActions("host", moderator, false, false)).toEqual(["demote", "remove"]);
        expect(memberActions("host", host, true, false)).toEqual([]);
    });

    it("lets Moderators remove Members only, never peers or the Host", () => {
        expect(memberActions("moderator", member, false, false)).toEqual(["remove"]);
        expect(memberActions("moderator", moderator, false, false)).toEqual([]);
        expect(memberActions("moderator", host, false, false)).toEqual([]);
        expect(memberActions("moderator", moderator, true, false)).toEqual([]);
    });

    it("gives Members nothing", () => {
        expect(memberActions("member", member, false, false)).toEqual([]);
        expect(memberActions("member", request, false, false)).toEqual([]);
    });

    it("lets the Host and Moderators approve or decline requests", () => {
        expect(memberActions("host", request, false, false)).toEqual(["approve", "decline"]);
        expect(memberActions("moderator", request, false, false)).toEqual(["approve", "decline"]);
    });

    it("keeps only removal once the album is read-only", () => {
        expect(memberActions("host", member, false, true)).toEqual(["remove"]);
        expect(memberActions("host", moderator, false, true)).toEqual(["remove"]);
        expect(memberActions("moderator", request, false, true)).toEqual(["decline"]);
    });
});

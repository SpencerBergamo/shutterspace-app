import { parseInviteInput } from "./inviteCode";

describe("parseInviteInput", () => {
    it.each([
        ["AB12cd", "AB12cd"],
        ["  AB12cd \n", "AB12cd"],
        ["https://shutterspace.app/invite/AB12cd", "AB12cd"],
        ["https://shutterspace.app/invite/AB12cd/", "AB12cd"],
        ["https://shutterspace.app/invite/AB12cd?ref=sms#x", "AB12cd"],
        ["shutterspace.app/invite/AB12cd", "AB12cd"],
        ["shutterspace://invite/AB12cd", "AB12cd"],
        ["Join my album! https://shutterspace.app/invite/AB12cd", "AB12cd"],
        ["abcdef1234", "abcdef1234"],
    ])("%j → %j", (input, expected) => {
        expect(parseInviteInput(input)).toBe(expected);
    });

    it.each([
        "",
        "   ",
        "abc",
        "hello world",
        "https://shutterspace.app/shareId/AB12cd",
        "https://example.com/page",
        "https://shutterspace.app/invite/",
        "https://shutterspace.app/invite/a%20b",
    ])("rejects %j", (input) => {
        expect(parseInviteInput(input)).toBeNull();
    });
});

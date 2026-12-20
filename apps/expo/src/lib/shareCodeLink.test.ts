import { parseScannedCode, shareProfileUrl } from "./shareCodeLink";

describe("parseScannedCode", () => {
    it.each([
        ["https://shutterspace.app/shareId/ABCD2345", { kind: "friend", code: "ABCD2345" }],
        ["https://www.shutterspace.app/shareId/ABCD2345/", { kind: "friend", code: "ABCD2345" }],
        ["https://shutterspace.app/shareId/ab-_12?ref=qr", { kind: "friend", code: "ab-_12" }],
        ["shutterspace://shareId/ABCD2345", { kind: "friend", code: "ABCD2345" }],
        [" https://shutterspace.app/invite/AB12cd \n", { kind: "invite", code: "AB12cd" }],
        ["shutterspace://invite/AB12cd", { kind: "invite", code: "AB12cd" }],
    ])("%j", (input, expected) => {
        expect(parseScannedCode(input)).toEqual(expected);
    });

    it.each([
        "",
        "ABCD2345",
        "https://example.com/shareId/ABCD2345",
        "https://shutterspace.app.evil.com/shareId/ABCD2345",
        "https://shutterspace.app/shareId/",
        "https://shutterspace.app/shareId/a%20b",
        "https://shutterspace.app/about",
        "WIFI:S:home;T:WPA;P:secret;;",
    ])("rejects %j", (input) => {
        expect(parseScannedCode(input)).toBeNull();
    });

    it("round-trips the link the share sheet encodes", () => {
        expect(parseScannedCode(shareProfileUrl("ABCD2345"))).toEqual({ kind: "friend", code: "ABCD2345" });
    });
});

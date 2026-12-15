/// <reference types="node" />
/**
 * Security-relevant pure helpers from the Convex backend (no Convex runtime needed).
 */
import { isValidObjectId, galleryObjectKey } from "@shutterspace/backend/convex/lib/albumCover";
import { verifyStreamWebhookSignature, WEBHOOK_TOLERANCE_MS } from "@shutterspace/backend/convex/lib/streamWebhook";
import {
    assertAllowedImage,
    assertValidSize,
    MAX_IMAGE_BYTES,
} from "@shutterspace/backend/convex/lib/uploadPolicy";
import { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import { createHmac } from "crypto";

describe("verifyStreamWebhookSignature", () => {
    const secret = "whsec_test";
    const body = JSON.stringify({ uid: "abc", status: { state: "ready" } });
    const now = 1_800_000_000_000;
    const time = String(Math.floor(now / 1000));
    const sign = (t: string, b: string, key = secret) =>
        createHmac("sha256", key).update(`${t}.${b}`).digest("hex");

    it("accepts a correctly signed, fresh webhook", () => {
        expect(verifyStreamWebhookSignature(`time=${time},sig1=${sign(time, body)}`, body, secret, now)).toBe(true);
    });

    it.each([
        ["garbage header", "nonsense"],
        ["missing sig1", `time=${time}`],
        ["missing time", `sig1=${"ab".repeat(32)}`],
        ["non-hex signature", `time=${time},sig1=zz`],
        ["short signature", `time=${time},sig1=abcd`],
    ])("rejects %s with a strict false (never a truthy object)", (_label, header) => {
        expect(verifyStreamWebhookSignature(header, body, secret, now)).toBe(false);
    });

    it("rejects a tampered body", () => {
        const header = `time=${time},sig1=${sign(time, body)}`;
        expect(verifyStreamWebhookSignature(header, body.replace("ready", "error"), secret, now)).toBe(false);
    });

    it("rejects the wrong secret", () => {
        const header = `time=${time},sig1=${sign(time, body, "other")}`;
        expect(verifyStreamWebhookSignature(header, body, secret, now)).toBe(false);
    });

    it("rejects replays outside the tolerance window", () => {
        const old = String(Math.floor((now - WEBHOOK_TOLERANCE_MS - 1000) / 1000));
        expect(verifyStreamWebhookSignature(`time=${old},sig1=${sign(old, body)}`, body, secret, now)).toBe(false);
    });

    it("rejects when no secret is configured", () => {
        expect(verifyStreamWebhookSignature(`time=${time},sig1=${sign(time, body, "")}`, body, "", now)).toBe(false);
    });
});

describe("upload policy", () => {
    it("allows real image types and normalizes the image/jpg alias", () => {
        expect(assertAllowedImage("JPG", "image/jpg")).toEqual({ extension: "jpg", contentType: "image/jpeg" });
        expect(assertAllowedImage("heic", "image/heic")).toEqual({ extension: "heic", contentType: "image/heic" });
    });

    it.each([
        ["html", "text/html"],
        ["svg", "image/svg+xml"],
        ["jpg", "text/html"], // mismatched pair
        ["js", "application/javascript"],
    ])("rejects .%s as %s", (ext, type) => {
        expect(() => assertAllowedImage(ext, type)).toThrow();
    });

    it("requires a positive integer size within the limit", () => {
        expect(() => assertValidSize(1234, MAX_IMAGE_BYTES)).not.toThrow();
        expect(() => assertValidSize(0, MAX_IMAGE_BYTES)).toThrow();
        expect(() => assertValidSize(1.5, MAX_IMAGE_BYTES)).toThrow();
        expect(() => assertValidSize(MAX_IMAGE_BYTES + 1, MAX_IMAGE_BYTES)).toThrow();
    });
});

describe("isValidObjectId", () => {
    it("accepts ids we mint", () => {
        expect(isValidObjectId("3f2b8c1e-9d4a-4b7e-a1c2-0f9e8d7c6b5a.jpg")).toBe(true);
        expect(isValidObjectId("cover.jpg")).toBe(true);
    });

    it.each(["../other/x.jpg", "a/b.jpg", "x", "x.", ".jpg", "x.jpg?y=1", `${"a".repeat(65)}.jpg`])(
        "rejects %s",
        (id) => {
            expect(isValidObjectId(id)).toBe(false);
        },
    );

    it("keys stay inside the album prefix", () => {
        expect(galleryObjectKey("album1" as Id<"albums">, "abc.jpg")).toBe("album/album1/abc.jpg");
    });
});

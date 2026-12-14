/// <reference types="node" />
"use node";

import { createHmac, timingSafeEqual } from "crypto";

export const WEBHOOK_TOLERANCE_MS = 5 * 60 * 1000;

/**
 * Verifies a Cloudflare Stream webhook `Webhook-Signature` header (`time=…,sig1=…`):
 * HMAC-SHA256 of `${time}.${rawBody}` with the webhook secret, within a replay window.
 * https://developers.cloudflare.com/stream/manage-video-library/using-webhooks/#verify-webhook-authenticity
 *
 * Pure, and strictly boolean: every malformed / stale / mismatched input is `false`.
 */
export function verifyStreamWebhookSignature(
    signatureHeader: string,
    rawBody: string,
    secret: string,
    now: number = Date.now(),
): boolean {
    if (!secret) return false;

    const parts: Record<string, string> = {};
    for (const part of signatureHeader.split(",")) {
        const [key, value] = part.split("=");
        if (key && value) parts[key.trim()] = value.trim();
    }
    const time = parts["time"];
    const signature = parts["sig1"];
    const timestamp = Number(time);

    if (!time || !Number.isFinite(timestamp) || !signature || !/^[0-9a-f]+$/i.test(signature)) {
        return false;
    }
    if (Math.abs(now - timestamp * 1000) > WEBHOOK_TOLERANCE_MS) return false;

    const expected = createHmac("sha256", secret).update(`${time}.${rawBody}`).digest();
    const received = Buffer.from(signature, "hex");
    // timingSafeEqual throws on length mismatch; the length itself isn't secret.
    if (received.length !== expected.length) return false;
    return timingSafeEqual(expected, received);
}

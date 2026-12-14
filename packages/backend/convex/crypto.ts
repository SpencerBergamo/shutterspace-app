/// <reference types="node" />
"use node";

import { v } from 'convex/values';
import crypto from 'crypto';
import { internalAction } from './_generated/server';
import { verifyStreamWebhookSignature } from './lib/streamWebhook';

/**
 * @file crypto.ts - nodejs crypto helper functions
 */

/**
 * Verifies a Cloudflare Stream webhook. Internal only (it was a public action), and the
 * result is a strict boolean: some failure paths used to return `{ valid: false }`, which
 * is truthy, so `http.ts` accepted forged webhooks.
 */
export const verifyWebhookSig = internalAction({
    args: {
        signatureHeader: v.string(),
        rawBody: v.string(),
    },
    returns: v.boolean(),
    handler: async (_ctx, { signatureHeader, rawBody }): Promise<boolean> => {
        const secret = process.env.CLOUDFLARE_STREAMS_WEBHOOK_SECRET;
        if (!secret) {
            console.error("CLOUDFLARE_STREAMS_WEBHOOK_SECRET is not set");
            return false;
        }
        return verifyStreamWebhookSignature(signatureHeader, rawBody, secret);
    }
});

export const generateRandomCode = internalAction({
    args: {
        length: v.number(),
    }, handler: async (ctx, { length }): Promise<string> => {
        const abs = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

        const bytes = new Uint8Array(length);
        crypto.getRandomValues(bytes);

        let code = '';
        for (let i = 0; i < length; i++) {
            code += abs[bytes[i] % abs.length];
        }

        return code;
    },
});
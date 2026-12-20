import { ConvexError } from "convex/values";
import { requireProfile } from "./lib/auth";
import { Doc } from "./_generated/dataModel";
import { mutation, MutationCtx } from "./_generated/server";

/**
 * Share codes (CONTEXT.md): the per-Profile code behind "add me as a friend"
 * links and QR codes, the only way to connect. Created on first use.
 */

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
const CODE_LENGTH = 8;
const MAX_ATTEMPTS = 5;

/** The caller's share code, creating one if they don't have it yet. */
export const ensureShareCode = mutation({
    args: {},
    handler: async (ctx): Promise<string> => {
        const profile = await requireProfile(ctx);
        if (profile.shareCode) return profile.shareCode;
        return await assignNewShareCode(ctx, profile);
    },
});

/** Replace the caller's share code, so links and QR codes already handed out stop working. */
export const resetShareCode = mutation({
    args: {},
    handler: async (ctx): Promise<string> => {
        const profile = await requireProfile(ctx);
        return await assignNewShareCode(ctx, profile);
    },
});

async function assignNewShareCode(ctx: MutationCtx, profile: Doc<"profiles">): Promise<string> {
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
        const code = randomCode();
        const taken = await ctx.db.query("profiles")
            .withIndex("by_shareCode", q => q.eq("shareCode", code))
            .first();
        if (taken) continue;

        await ctx.db.patch(profile._id, { shareCode: code, shareCodeUpdatedAt: Date.now() });
        return code;
    }
    throw new ConvexError("Couldn't create a share code. Please try again.");
}

function randomCode(): string {
    const bytes = new Uint8Array(CODE_LENGTH);
    crypto.getRandomValues(bytes);
    let code = "";
    // 256 isn't a multiple of the alphabet size; the slight bias is fine for a non-secret invite code.
    for (const byte of bytes) code += ALPHABET[byte % ALPHABET.length];
    return code;
}

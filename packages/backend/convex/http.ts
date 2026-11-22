import { httpRouter } from "convex/server";
import { internal } from "./_generated/api";
import { httpAction } from "./_generated/server";

const http = httpRouter();

http.route({
    path: '/cloudflare/streams-webhook',
    method: 'POST',
    handler: httpAction(async (ctx, request) => {
        const signatureHeader = request.headers.get("Webhook-Signature");
        const rawBody = await request.text();
        if (!signatureHeader || !rawBody) {
            return new Response("Invalid Signature", { status: 400 });
        }

        const valid = await ctx.runAction(internal.crypto.verifyWebhookSig, {
            signatureHeader,
            rawBody,
        });
        if (valid !== true) {
            return new Response("Invalid Signature", { status: 400 });
        }

        let payload: { uid?: unknown; status?: { state?: unknown } };
        try {
            payload = JSON.parse(rawBody);
        } catch {
            return new Response("Invalid JSON", { status: 400 });
        }
        const uid = payload.uid;
        if (typeof uid !== "string" || !uid) return new Response("Missing UID", { status: 400 });

        // Stream only notifies on terminal states; ignore anything else rather than
        // marking a still-processing video as failed.
        const state = payload.status?.state;
        if (state !== "ready" && state !== "error") return new Response(null, { status: 200 });
        const status = state;

        await ctx.runMutation(internal.media.updateMediaVideoStatus, {
            videoUid: uid,
            status: status,
        });

        return new Response(null, { status: 200 });
    }),
});

export default http;
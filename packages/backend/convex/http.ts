import { httpRouter } from "convex/server";
import { resolveStreamVideoStatus, streamErrorCode } from "./lib/streamStatus";
import { internal } from "./_generated/api";
import { Id } from "./_generated/dataModel";
import { httpAction } from "./_generated/server";
import { secretsMatch, THUMB_BACKFILL_SECRET_HEADER } from "./lib/thumbnailBackfill";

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

        let payload: { uid?: unknown; duration?: unknown; status?: { state?: unknown; errorReasonCode?: unknown } };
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
        const reason = payload.status?.errorReasonCode;
        const lookup = {
            found: true as const,
            state,
            errorCode: typeof reason === "string" ? reason : undefined,
            durationSeconds: typeof payload.duration === "number" ? payload.duration : undefined,
        };
        const status = resolveStreamVideoStatus(lookup) ?? state;

        await ctx.runMutation(internal.media.updateMediaVideoStatus, {
            videoUid: uid,
            status: status,
            errorCode: status === "error" ? streamErrorCode(lookup) : undefined,
        });

        return new Response(null, { status: 200 });
    }),
});

// -----------------------------------------------------------------------------
// 1.2.0 one-off: thumbnail backfill for pre-#11 images (tools/thumb-backfill).
// Closed unless the THUMB_BACKFILL_SECRET env var is set on this deployment;
// remove it once the backfill is done.
// -----------------------------------------------------------------------------

function backfillAuthorized(request: Request): boolean {
    return secretsMatch(request.headers.get(THUMB_BACKFILL_SECRET_HEADER), process.env.THUMB_BACKFILL_SECRET);
}

async function readJson(request: Request): Promise<Record<string, unknown> | null> {
    try {
        const body = await request.json();
        return body && typeof body === "object" ? (body as Record<string, unknown>) : null;
    } catch {
        return null;
    }
}

http.route({
    path: "/thumb-backfill/list",
    method: "POST",
    handler: httpAction(async (ctx, request) => {
        if (!backfillAuthorized(request)) return new Response("Not found", { status: 404 });
        const body = await readJson(request);
        const cursor = typeof body?.cursor === "string" ? body.cursor : null;
        const page = await ctx.runQuery(internal.thumbnailBackfill.listCandidates, { cursor });
        return Response.json(page);
    }),
});

http.route({
    path: "/thumb-backfill/attach",
    method: "POST",
    handler: httpAction(async (ctx, request) => {
        if (!backfillAuthorized(request)) return new Response("Not found", { status: 404 });
        const body = await readJson(request);
        const mediaId = typeof body?.mediaId === "string" ? body.mediaId : null;
        const thumbId = typeof body?.thumbId === "string" ? body.thumbId : null;
        const size = typeof body?.size === "number" ? body.size : null;
        if (!mediaId || !thumbId || size === null) return new Response("Bad request", { status: 400 });
        const result = await ctx.runMutation(internal.thumbnailBackfill.attach, {
            mediaId: mediaId as Id<"media">,
            thumbId,
            size,
        });
        return Response.json({ result });
    }),
});

export default http;

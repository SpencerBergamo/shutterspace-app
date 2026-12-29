/**
 * One-off (Shutterspace 1.2.0): grid thumbnails for images uploaded before #11.
 *
 * Each POST /run processes one scan page of the media table:
 *   Convex /thumb-backfill/list → for each candidate: R2 get original →
 *   Images binding (HEIC ok, EXIF orientation applied) → R2 put <uuid>-thumb.jpg →
 *   Convex /thumb-backfill/attach.
 * Returns the next cursor; run.sh loops until isDone. See README.md.
 *
 * Output matches the app's own thumbnails (apps/expo/src/lib/uploads/thumbnail.ts):
 * JPEG, long edge 1200px, quality 0.7, never upscaled.
 */

const SECRET_HEADER = "X-Thumb-Backfill-Secret";
const THUMB_LONG_EDGE = 1200;
const THUMB_QUALITY = 70;
/** Matches MAX_THUMBNAIL_BYTES in packages/backend/convex/lib/uploadPolicy.ts. */
const MAX_THUMBNAIL_BYTES = 1_000_000;
/** Thumbnails made in parallel within one run. */
const CONCURRENCY = 4;

interface Env {
    UPLOADS: R2Bucket;
    IMAGES: ImagesBinding;
    /** e.g. https://<deployment>.convex.site */
    CONVEX_SITE_URL: string;
    /** Same value as the Convex deployment's THUMB_BACKFILL_SECRET. */
    THUMB_BACKFILL_SECRET: string;
}

type Item = { mediaId: string; sourceKey: string; thumbKey: string; thumbId: string };
type Outcome = "attached" | "kept" | "gone" | "missing-original" | "too-large" | "failed";

export default {
    async fetch(request: Request, env: Env): Promise<Response> {
        const url = new URL(request.url);
        if (request.method !== "POST" || url.pathname !== "/run") return new Response("Not found", { status: 404 });
        if (!env.THUMB_BACKFILL_SECRET || request.headers.get(SECRET_HEADER) !== env.THUMB_BACKFILL_SECRET) {
            return new Response("Not found", { status: 404 });
        }

        const { cursor } = (await request.json().catch(() => ({}))) as { cursor?: string | null };
        const page = (await convex(env, "list", { cursor: cursor ?? null })) as {
            items: Item[];
            cursor: string;
            isDone: boolean;
        };

        const counts: Record<Outcome, number> = {
            attached: 0, kept: 0, gone: 0, "missing-original": 0, "too-large": 0, failed: 0,
        };
        const failures: { mediaId: string; error: string }[] = [];

        for (let i = 0; i < page.items.length; i += CONCURRENCY) {
            await Promise.all(page.items.slice(i, i + CONCURRENCY).map(async (item) => {
                try {
                    counts[await backfillOne(env, item)]++;
                } catch (error) {
                    counts.failed++;
                    failures.push({ mediaId: item.mediaId, error: String(error) });
                }
            }));
        }

        return Response.json({ cursor: page.cursor, isDone: page.isDone, candidates: page.items.length, counts, failures });
    },
} satisfies ExportedHandler<Env>;

async function backfillOne(env: Env, item: Item): Promise<Outcome> {
    const original = await env.UPLOADS.get(item.sourceKey);
    if (!original) return "missing-original";

    const result = await env.IMAGES.input(original.body)
        .transform({ width: THUMB_LONG_EDGE, height: THUMB_LONG_EDGE, fit: "scale-down" })
        .output({ format: "image/jpeg", quality: THUMB_QUALITY });
    const bytes = await result.response().arrayBuffer();
    if (bytes.byteLength === 0) throw new Error("empty thumbnail");
    if (bytes.byteLength > MAX_THUMBNAIL_BYTES) return "too-large";

    await env.UPLOADS.put(item.thumbKey, bytes, { httpMetadata: { contentType: "image/jpeg" } });

    const { result: attach } = (await convex(env, "attach", {
        mediaId: item.mediaId,
        thumbId: item.thumbId,
        size: bytes.byteLength,
    })) as { result: "attached" | "kept" | "gone" };

    // Row deleted (or no longer eligible) while we worked: its delete only removed the
    // original, so drop the thumbnail we just wrote. Never on "kept": same object.
    if (attach === "gone") await env.UPLOADS.delete(item.thumbKey);
    return attach;
}

async function convex(env: Env, route: "list" | "attach", body: unknown): Promise<unknown> {
    const response = await fetch(`${env.CONVEX_SITE_URL}/thumb-backfill/${route}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", [SECRET_HEADER]: env.THUMB_BACKFILL_SECRET },
        body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error(`Convex ${route}: HTTP ${response.status}`);
    return response.json();
}

# Thumbnail backfill (one-off, Shutterspace 1.2.0)

Images uploaded before #11 have no grid thumbnail, so the gallery grid downloads
their full originals. This Worker makes the missing `<uuid>-thumb.jpg` for each one
with the Cloudflare Images binding (reads HEIC; applies EXIF orientation), writes it
next to the original in R2, and records it on the media row through Convex.

- **Cost:** one Images transformation per legacy photo, once. The first 5,000 a month
  are free, then $0.50 per 1,000. Storage is about 20–80 KB per photo.
- **Billing:** these thumbnails don't count toward the uploader's storage quota
  (`thumbExcludedFromUsage`).
- **Safe to re-run.** Rows that already have a thumbnail are skipped, and a thumbnail
  whose row was deleted mid-run is removed again.

## Run (dev first, then production)

Use `--env dev` or `--env production` and the matching Convex deployment
(no flag = dev, `--prod` = production).

```sh
cd tools/thumb-backfill
SECRET=$(openssl rand -hex 32)

# 1. Open the Convex routes (closed while the env var is unset).
npx convex env set THUMB_BACKFILL_SECRET "$SECRET"        # add --prod for production

# 2. Deploy the Worker with the same secret.
npx wrangler deploy --env dev
echo "$SECRET" | npx wrangler secret put THUMB_BACKFILL_SECRET --env dev

# 3. Drive it until the table is scanned (prints per-page counts and the resume cursor).
WORKER_URL=https://shutterspace-thumb-backfill-dev.<your-subdomain>.workers.dev \
THUMB_BACKFILL_SECRET="$SECRET" ./run.sh

# 4. Close everything.
npx wrangler delete --env dev
npx convex env remove THUMB_BACKFILL_SECRET               # add --prod for production
```

Requires the Images binding on the account (Images Free covers 5,000 transformations a
month; above that, an Images Paid plan) and `jq` locally. Check that the `uploads`
bucket in `wrangler.jsonc` is the one the target Convex deployment uses.

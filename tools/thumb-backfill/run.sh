#!/usr/bin/env bash
# Drives the backfill Worker page by page until the media table is scanned.
#   WORKER_URL=https://shutterspace-thumb-backfill-dev.<sub>.workers.dev \
#   THUMB_BACKFILL_SECRET=... ./run.sh [start-cursor]
set -euo pipefail
: "${WORKER_URL:?set WORKER_URL}" "${THUMB_BACKFILL_SECRET:?set THUMB_BACKFILL_SECRET}"

cursor="${1:-}"
while :; do
  body=$(jq -n --arg c "$cursor" '{cursor: (if $c == "" then null else $c end)}')
  res=$(curl -sS --fail-with-body -X POST "$WORKER_URL/run" \
    -H "Content-Type: application/json" -H "X-Thumb-Backfill-Secret: $THUMB_BACKFILL_SECRET" -d "$body")
  echo "$res" | jq -c '{candidates, counts, failures}'
  cursor=$(echo "$res" | jq -r .cursor)
  # Resume point if this script is interrupted: ./run.sh "<cursor>"
  echo "next cursor: $cursor" >&2
  [ "$(echo "$res" | jq -r .isDone)" = "true" ] && break
done
echo "done" >&2

# Shutterspace — Domain Glossary (CONTEXT.md)

The canonical vocabulary for Shutterspace. Use these terms exactly — in code,
schema, UI copy, and conversation. If a term here and the code disagree, the code
is wrong until this file is changed deliberately.

Shutterspace is an Expo (iOS + Android) app for **collaborative photo/video albums**.
Stack: Firebase Auth (identity) · Convex (database + server logic) · Cloudflare
R2 (images/avatars) + Stream (video).

---

## People & access

- **Profile** — A Shutterspace user. Backed by a Firebase identity (`firebaseUID`),
  represented by the `profiles` table. One human = one profile.

- **Album** — A collaborative collection of media owned by exactly one Host. May
  optionally describe a time-bound, located **Event** (see below).

- **Host** — The single **Owner** of an album. Stored as `albums.hostId` (one
  field, one owner — structurally enforced). The Host is *not* stored as an
  `albumMembers` row; Host status is derived from `hostId`. The Host still counts
  as a full member of the album (appears in the roster, can upload/comment/like).
  "Owner" is the product-facing word; **Host** is the canonical domain term.

- **Moderator** — A trusted, non-owner member. May exist in any number per album.
  Powers above a Member, below the Host (see Permission model).

- **Member** — A regular participant. Can upload media and fully control **their
  own** content, but cannot act on others'.

- **Role** — A member's permission tier *within one album*: `member` or
  `moderator`. (Host is **not** a role — it is `albums.hostId`.) Lives on the
  `albumMembers.role` field.

- **Membership status** — The *lifecycle* state of a membership, kept **separate**
  from Role: `pending` (requested/invited, not yet active) or `active`. Splitting
  this from Role prevents a not-yet-approved person from ever being mistaken for a
  real member.

- **Roster** — The list of people in an album: the Host (derived from `hostId`)
  plus all `active` `albumMembers`.

## Permission model (per album)

| Capability | Member | Moderator | Host |
|---|---|---|---|
| Upload media | ✓ | ✓ | ✓ |
| Delete **own** media | ✓ | ✓ | ✓ |
| Comment / react on media | ✓ | ✓ | ✓ |
| Caption media | own only | own only | ✓ (any) |
| Move media to another album | own only | own only | own only |
| Delete/moderate **others'** content | ✗ | ✓ — any **non-Host** content (incl. other moderators') | ✓ |
| Remove people | ✗ | members only | anyone |
| Leave (keep or delete own data) | ✓ | ✓ | ✗ (deletes instead) |
| Delete all own data in the album | ✓ | ✓ | ✗ (deletes instead) |
| Promote/demote moderators | ✗ | ✗ | ✓ |
| Edit album/event settings (title, dates, location) | ✗ | ✓ | ✓ |
| Delete the whole album | ✗ | ✗ | ✓ |
| Transfer ownership | ✗ | ✗ | ✓ |

Two deliberate asymmetries:
- **Content moderation is flat** among non-Hosts: a Moderator may remove *any*
  non-Host's content, including another Moderator's. Host content is untouchable.
- **People removal is ranked**: a Moderator may only remove Members — never a
  peer Moderator or the Host. (Clean up anything; expel no peers.)

## Event & time

- **Event** — The optional time-and-place aspect of an album (a wedding, a trip, a
  party). An album with event data has a **date range** and (optionally) a
  **location**. Event data is descriptive *and* drives the lifecycle (see below).

- **Date range** — `{ start, end?, timezone }`. `start`/`end` are **epoch
  milliseconds**; `timezone` is the event's **IANA zone** (e.g.
  `America/New_York`), derived from the location, so the event displays in
  *venue-local* time regardless of the viewer's device.

- **Moment-in-time representation** — Every timestamp in the system (event
  start/end, `expiresAt`, `dateTaken`, etc.) is **epoch milliseconds (number)**.
  No ISO strings in the database. Timezone is stored separately only where
  venue-local display matters (the Event).

- **Album status** — Explicit lifecycle state: `active` → `archived` → `trashed`.
  - **active** — Normal; accepts uploads and edits.
  - **archived** — Read-only after expiry. New uploads/edits blocked, but a member
    may still **delete their own** content. Stays viewable indefinitely.
  - **trashed** — Host-deleted; read-only to the roster for a 30-day **deletion
    notice** (ADR-0005), restorable by the Host until purge.

- **`expiresAt`** — Epoch ms when the album auto-**archives**. Default = event
  `end` + a grace window (so stragglers can still upload); host may override.
  Expiry only archives — it **never** auto-purges.

- **Trash & purge** — Only the **Host** can delete an album. Deleting moves it to
  `trashed`, schedules a hard **purge** at `deletionScheduledAt` (a Convex
  scheduled function, `scheduledDeletionId`), and lets the host **restore** until
  then. Purge removes Convex docs **and** R2 objects / Stream videos.

- **Deletion notice** — The 30 days between trash and purge (ADR-0005). Members
  still see the album, marked "Deletes in N days", and can view, save or move
  out their media, delete their own content, or leave. Nothing new can be added:
  no uploads, comments, reactions, flags or joins. There is no ownership transfer.

- **Leave** — A non-Host member exits an album, choosing to **keep** or **delete**
  what they added. The Host can't leave; they delete the album instead.

- **Account deletion** — A Profile asks to be deleted (ADR-0006). There's a
  30-day grace period: the account is hidden from discovery, its hosted albums
  enter their **deletion notice**, and signing back in cancels everything. At the
  end, everything the Profile added anywhere is hard-deleted, along with their
  memberships, friendships, avatar, Firebase user and profile.

- **Delete my data** — A non-Host member purges everything they added to one
  album (media, comments and replies to them, reactions, flags) and stays a
  member.

## Media

- **Media** — A single image or video in an album (`media` table). Carries an
  `identifier` discriminated by `type: 'image' | 'video'`.
- **Image** — Stored in Cloudflare R2 (`uploads` bucket), keyed
  `album/{albumId}/{imageId}`. Served via short-lived signed URLs.
- **Video** — Stored in Cloudflare Stream (`requireSignedURLs`), referenced by
  `videoUid`. Played via signed HLS manifest. Up to 5 minutes and 3 GB.
- **Video upload** — The phone's OS sends a video to R2 in independent 64 MB parts
  (`video-uploads/…`), so it continues with the app in the background. The backend tracks
  it in `videoUploads`, joins the parts, has Stream copy the video, creates the `media`
  row, then deletes the R2 copy. It does this without the app if needed. App builds
  before 1.1.3 upload straight to Stream (200 MB limit).
- **Avatar** — A profile picture in R2 (`avatar` bucket, public).
- **Media deletion is immediate** — Deleting media (by its owner, or moderation by
  a Moderator/Host) is a **hard delete**: the doc and the R2/Stream asset are
  removed now. There is no per-media trash; album-level **trash** is the only undo.
- **Media metadata is immutable** — `filename`, `dateTaken`, and `location` are set
  at upload from the asset/EXIF and **cannot be edited** afterward. To change them,
  delete and re-upload. (Albums can still be archived/read-only for *uploads*; this
  does not block comments/reactions.)
- **Caption** — Optional text on one media item (`media.caption`), shown in the
  viewer in place of the date. Unlike the metadata above it stays editable, by the
  uploader or the album's Host; blocked while the album is archived.
- **Move** — The uploader may move their own (ready) media to another **active**
  album they belong to. Comments and reactions travel with it; images are copied
  to the target album's R2 prefix, videos only change album.
- **Flag** — A member may flag someone else's media as inappropriate
  (`mediaReports`, one per member per media). No review queue yet.
- **Upload failures**: uploads that fail on the device are recorded in `uploadFailures` (latest 50
  per profile, no filenames or URLs) and logged, since they never reach Cloudflare.

## Storage

- **`storageUsedBytes`** — Running total of bytes this Profile currently has stored
  **globally** across all albums (images and videos counted as actual file bytes).
  Incremented on upload; **decremented on hard delete**.

- **No storage limit** — Usage is tracked, not capped. `profiles.storageLimitBytes`
  is an unused leftover. Per-file size caps still apply (`lib/uploadPolicy.ts`).

## Comments & reactions

- **Comment** — Any **active** album member may comment on any media in the album,
  including when the album is **archived** (comments are social, not uploads).

- **Comment deletion** — Author may delete own comments; Moderator/Host may delete
  **any** comment (content moderation, flat among non-Hosts — mirrors media).

- **Threading** — **One level** of replies: a top-level comment plus direct replies
  via `parentCommentId`. No deeper nesting.

- **Reaction** — Any member may react to media with **one emoji** from a fixed set
  (`REACTION_EMOJIS`), change it, or remove it (`reactions` table). Reactions are
  **not moderatable** — lightweight signals, not content; only the reactor can
  change them. Allowed on any album status including archived. A **like** is the
  legacy form of a ❤️ reaction (`likes` table, migrated by
  `backfillReactionsFromLikes`, then dropped).

## Joining & invitations

There are exactly two doors into an album: **invite links** and **direct-add**.

- **Invite link** — A 6-char code (`inviteCodes`) pointing at an album, carrying a
  **role** (`member` | `moderator`). Redeeming it joins the album; what happens on
  redeem is governed by the album's policy flags, not the link.

- **`openInvites`** (album policy) — May ordinary **Members** create invite links?
  Host and Moderators always can. (This is *who may invite* — nothing to do with
  approval.)

- **`autoAccept`** (album policy) — On redeeming a link: `true` → join **instantly
  as `active`**; `false` → land as **`pending`** until a Host/Moderator approves.
  (This is *how joining is moderated*.)

- **Invite role rules** — Members and Moderators may only invite at **`member`**.
  Granting **`moderator`** — by invite *or* promotion — is **Host-only** (see
  ADR-0001).

- **Direct-add** — A Host/Moderator adds an existing **in-app friend** to the album.
  This is **instant `active`** (friendship implies consent; the person can leave).
  Users are *not* searchable by name/username, so direct-add draws only from the
  adder's friends.

- **Friendship** — A connection between two Profiles (`friendships`;
  `pending`/`accepted`/`blocked`/`rejected`). A separate social graph whose main job
  is to enable direct-add.

- **Share code** — A per-Profile code (`profiles.shareCode`) behind "add me as a
  friend" links and QR codes (`shutterspace.app/shareId/{code}`), shared from the share-code sheet. The
  *only* way to connect, since there is no username/name search. Created on
  first use; the owner can **reset** it, which kills links already handed out.

- **Friend request** — Opening someone's share code sends them a `pending`
  friendship; they accept or decline it on the Friends screen. If they had
  already sent you one, opening their code accepts it. Either side can remove
  the friendship later.


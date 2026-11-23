import { ConvexError } from "convex/values";
import { MemberRole } from "../../types/Album";
import { Doc, Id } from "../_generated/dataModel";
import { MutationCtx, QueryCtx } from "../_generated/server";

/**
 * Auth helpers for queries and mutations.
 *
 * Use these instead of `ctx.runQuery(api.profile.*)` / `ctx.runQuery(api.albumMembers.*)`:
 * a nested `runQuery` is a separate function invocation with its own overhead.
 * Actions have no `ctx.db`, so they keep calling the public queries.
 */

type Ctx = QueryCtx | MutationCtx;

/** The signed-in caller's profile, or null when signed out or no profile exists yet. */
export async function getCurrentProfile(ctx: Ctx): Promise<Doc<"profiles"> | null> {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return null;

    return await ctx.db.query("profiles")
        .withIndex("by_firebase_uid", q => q.eq("firebaseUID", identity.user_id as string))
        .first();
}

/** The caller's profile. Throws when signed out or when no profile exists. */
export async function requireProfile(
    ctx: Ctx,
    notFoundMessage = "User Not Found",
): Promise<Doc<"profiles">> {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new ConvexError("Not Authenticated");

    const profile = await ctx.db.query("profiles")
        .withIndex("by_firebase_uid", q => q.eq("firebaseUID", identity.user_id as string))
        .first();
    if (!profile) throw new ConvexError(notFoundMessage);
    return profile;
}

/**
 * A profile's effective role in an album (ADR-0001).
 *
 * The Host is the single owner, stored only as `albums.hostId` (no `albumMembers`
 * row), so Host status is derived here. `pending` memberships do not grant access
 * and resolve to `not-a-member`. Returns the persisted role (`member`/`moderator`)
 * for active members.
 */
export async function deriveEffectiveRole(
    ctx: Ctx,
    albumId: Id<"albums">,
    profileId: Id<"profiles">,
): Promise<MemberRole> {
    const album = await ctx.db.get(albumId);
    if (!album) return "not-a-member";
    if (album.hostId === profileId) return "host";

    const membership = await ctx.db.query("albumMembers")
        .withIndex("by_album_profileId", q => q.eq("albumId", albumId)
            .eq("profileId", profileId))
        .first();

    if (!membership) return "not-a-member";

    // Dual-read: legacy role:'host' / role:'pending' still present until phase-2 drop.
    const legacyRole = membership.role as string;
    if (legacyRole === "host") return "host";
    if (legacyRole === "pending" || membership.status === "pending") return "not-a-member";
    if (membership.status !== undefined && membership.status !== "active") return "not-a-member";

    if (legacyRole === "member" || legacyRole === "moderator") {
        return legacyRole;
    }
    return "not-a-member";
}

/**
 * The caller's role in an album. Same contract as `albumMembers.getMembership`:
 * throws when there's no profile, otherwise returns a role (possibly `not-a-member`).
 */
export async function getMembershipRole(
    ctx: Ctx,
    albumId: Id<"albums">,
): Promise<MemberRole> {
    const profile = await requireProfile(ctx);
    return await deriveEffectiveRole(ctx, albumId, profile._id);
}

/** The caller's profile and role. Throws unless they are an active member or the Host. */
export async function requireMembership(
    ctx: Ctx,
    albumId: Id<"albums">,
    notMemberMessage = "You are not a member of this album",
): Promise<{ profile: Doc<"profiles">; role: Exclude<MemberRole, "not-a-member"> }> {
    const profile = await requireProfile(ctx);
    const role = await deriveEffectiveRole(ctx, albumId, profile._id);
    if (role === "not-a-member") throw new ConvexError(notMemberMessage);
    return { profile, role };
}

import { ConvexError, v } from "convex/values";
import { MemberRole, Membership, RosterEntry } from "../types/Album";
import { internal } from "./_generated/api";
import { Id } from "./_generated/dataModel";
import { internalMutation, mutation, MutationCtx, query, QueryCtx } from "./_generated/server";
import { albumAllowsEdits } from "./lib/albumLifecycle";
import { deriveEffectiveRole, getMembershipRole, requireMembership, requireProfile } from "./lib/auth";
import { isActiveMembership, notify } from "./lib/notifications";


// ADR-0001 helpers now live in lib/auth.ts; re-exported for existing importers.
export { deriveEffectiveRole, getCurrentProfile } from "./lib/auth";


// --------------------
// DEC 23
// --------------------
export const queryMembership = query({
    args: { albumId: v.id('albums') },
    handler: async (ctx, { albumId }): Promise<MemberRole> => {
        return await getMembershipRole(ctx, albumId);
    }
});

export const queryAllMemberships = query({
    args: { albumId: v.id('albums') },
    handler: async (ctx, { albumId }): Promise<Membership[]> => {
        const session = await ctx.auth.getUserIdentity();
        if (!session) throw new ConvexError("Not Authenticated");

        return await ctx.db.query('albumMembers').withIndex('by_albumId', q => q.eq('albumId', albumId)).collect();
    }
});

export const addNewMember = mutation({
    args: {
        albumId: v.id('albums'),
        memberId: v.id('profiles'),
    }, handler: async (ctx, { albumId, memberId }) => {
        const album = await ctx.db.get(albumId);
        if (!album) throw new ConvexError("Album not found");

        const membership = await getMembershipRole(ctx, albumId);
        if (!album.openInvites && membership !== 'host' && membership !== 'moderator') throw new ConvexError("Not authorized");



    }
})

export const addMembers = mutation({
    args: {
        albumId: v.id('albums'),
        newMembers: v.array(v.id('profiles')),
    }, handler: async (ctx, { albumId, newMembers }) => {
        const album = await ctx.db.get(albumId);
        if (!album) throw new ConvexError('Album not found');
        if (!albumAllowsEdits(album)) throw new ConvexError('Album is read-only');

        const profile = await requireProfile(ctx, 'No User Found');

        // ADR-0001: Host is derived from hostId. Host/Moderator may always add;
        // ordinary members only when the album allows open invites.
        const role = await deriveEffectiveRole(ctx, albumId, profile._id);
        if (role === 'not-a-member') throw new ConvexError('Not Authorized');
        if (!album.openInvites && role !== 'host' && role !== 'moderator') throw new ConvexError('Not Authorized');

        const now = Date.now();
        await ctx.db.patch(albumId, { updatedAt: now });

        // Add new members (skip the Host and anyone already in the album).
        return await Promise.all(newMembers.map(async (memberId) => {
            if (memberId === album.hostId) return null;

            const existing = await ctx.db.query('albumMembers')
                .withIndex('by_album_profileId', q => q.eq('albumId', albumId)
                    .eq('profileId', memberId))
                .first();
            if (existing) return existing._id;

            const membershipId = await ctx.db.insert('albumMembers', {
                albumId,
                profileId: memberId,
                role: 'member',
                status: 'active',
                joinedAt: now,
                updatedAt: now,
            });
            await notify(ctx, { recipientId: memberId, kind: 'added_to_album', albumId, actorId: profile._id });
            return membershipId;
        }));
    }
})

// --------------------
// OLD
// --------------------
export const getMembership = query({
    args: {
        albumId: v.id("albums"),
    }, handler: async (ctx, { albumId }): Promise<MemberRole> => {
        return await getMembershipRole(ctx, albumId);
    }
})

export const getMemberships = query({
    args: { albumId: v.id('albums') },
    handler: async (ctx, { albumId }): Promise<Membership[]> => {
        const membership = await getMembershipRole(ctx, albumId);
        if (!membership || membership === 'not-a-member') throw new Error('You are not a member of this album');

        return await ctx.db.query('albumMembers')
            .withIndex('by_albumId', q => q.eq('albumId', albumId))
            .collect();
    }
})

export const addMember = internalMutation({
    args: {
        albumId: v.id("albums"),
        profileId: v.id("profiles"),
        role: v.union(
            v.literal('member'),
            v.literal('moderator'),
        ),
        status: v.optional(v.union(
            v.literal('pending'),
            v.literal('active'),
        )),
    }, handler: async (ctx, { albumId, profileId, role, status }) => {
        const now = Date.now();
        return await ctx.db.insert('albumMembers', {
            albumId,
            profileId,
            role,
            status: status ?? 'active',
            joinedAt: now,
            updatedAt: now,
        });
    }
})

/**
 * Leave an album (ADR-0005). The Host can't leave: they delete the album instead.
 * With `removeData`, the member's media, comments, reactions and reports in the
 * album are purged too; otherwise they stay. Allowed in any album status,
 * including trashed. A pending member leaving just withdraws their request.
 */
export const leaveAlbum = mutation({
    args: { albumId: v.id('albums'), removeData: v.optional(v.boolean()) },
    handler: async (ctx, { albumId, removeData }) => {
        const profile = await requireProfile(ctx);
        const album = await ctx.db.get(albumId);
        if (!album) throw new ConvexError("Album not found");
        if (album.hostId === profile._id) {
            throw new ConvexError("The host can't leave an album. Delete it instead.");
        }

        const membership = await ctx.db.query('albumMembers')
            .withIndex('by_album_profileId', q => q.eq('albumId', albumId)
                .eq('profileId', profile._id))
            .first();
        if (!membership) throw new ConvexError("You are not a member of this album");

        await ctx.db.delete(membership._id);
        if (removeData) {
            await ctx.scheduler.runAfter(0, internal.memberData.purgeMemberAlbumData, {
                albumId,
                profileId: profile._id,
            });
        }
    }
})

/**
 * "Delete My Data" (ADR-0005): purge the caller's media, comments, reactions and
 * reports from an album while staying a member. Not for the Host, who deletes the
 * album instead. Allowed in any album status, including archived and trashed.
 */
export const deleteMyAlbumData = mutation({
    args: { albumId: v.id('albums') },
    handler: async (ctx, { albumId }) => {
        const { profile, role } = await requireMembership(ctx, albumId);
        if (role === 'host') throw new ConvexError("The host can't do this. Delete the album instead.");

        await ctx.scheduler.runAfter(0, internal.memberData.purgeMemberAlbumData, {
            albumId,
            profileId: profile._id,
        });
    }
})

/**
 * Remove someone from an album (ADR-0001, people removal is ranked): the Host
 * may remove anyone; a Moderator may remove only Members (or decline a pending
 * request). Their content stays. To remove yourself, use `leaveAlbum`.
 */
export const removeMember = mutation({
    args: { albumId: v.id('albums'), profileId: v.id('profiles') },
    handler: async (ctx, { albumId, profileId }) => {
        const { profile, role } = await requireMembership(ctx, albumId);
        if (profileId === profile._id) throw new ConvexError("Use Leave Album to remove yourself");
        if (role !== 'host' && role !== 'moderator') throw new ConvexError("You don't have permission to remove people");

        const membership = await ctx.db.query('albumMembers')
            .withIndex('by_album_profileId', q => q.eq('albumId', albumId)
                .eq('profileId', profileId))
            .first();
        if (!membership) throw new ConvexError("They aren't in this album");

        // Legacy role:'host' rows (pre phase-2) are the Host, who can't be removed.
        const targetRole = membership.role as string;
        const targetIsPending = targetRole === 'pending' || membership.status === 'pending';
        if (targetRole === 'host') throw new ConvexError("The host can't be removed");
        if (role === 'moderator' && targetRole !== 'member' && !targetIsPending) {
            throw new ConvexError("Moderators can only remove members");
        }

        await ctx.db.delete(membership._id);
    }
})

// --------------------
// Manage Members
// --------------------

const rosterEntryValidator = v.object({
    profileId: v.id('profiles'),
    role: v.union(v.literal('host'), v.literal('moderator'), v.literal('member')),
    status: v.union(v.literal('pending'), v.literal('active')),
    joinedAt: v.optional(v.number()),
    nickname: v.optional(v.string()),
    avatarKey: v.optional(v.string()),
    ssoAvatarUrl: v.optional(v.string()),
});

/**
 * The album's people for Manage Members: the Host (derived from `hostId`,
 * ADR-0001), then active members and, for the Host and Moderators, pending
 * requests. Members see only the roster.
 */
export const getRoster = query({
    args: { albumId: v.id('albums') },
    returns: v.array(rosterEntryValidator),
    handler: async (ctx, { albumId }): Promise<RosterEntry[]> => {
        const { role } = await requireMembership(ctx, albumId);
        const album = await ctx.db.get(albumId);
        if (!album) throw new ConvexError("Album not found");
        const canSeeRequests = role === 'host' || role === 'moderator';

        const rows = await ctx.db.query('albumMembers')
            .withIndex('by_albumId', q => q.eq('albumId', albumId))
            .collect();

        const entries: RosterEntry[] = [await rosterEntry(ctx, album.hostId, 'host', 'active')];
        for (const row of rows) {
            // Legacy role:'host' rows duplicate the Host above.
            if ((row.role as string) === 'host' || row.profileId === album.hostId) continue;
            const active = isActiveMembership(row);
            if (!active && !canSeeRequests) continue;
            entries.push(await rosterEntry(
                ctx,
                row.profileId,
                row.role === 'moderator' ? 'moderator' : 'member',
                active ? 'active' : 'pending',
                row.joinedAt,
            ));
        }
        return entries;
    }
})

async function rosterEntry(
    ctx: QueryCtx,
    profileId: Id<'profiles'>,
    role: RosterEntry['role'],
    status: RosterEntry['status'],
    joinedAt?: number,
): Promise<RosterEntry> {
    const profile = await ctx.db.get(profileId);
    return {
        profileId,
        role,
        status,
        joinedAt,
        nickname: profile?.nickname,
        avatarKey: profile?.avatarKey,
        ssoAvatarUrl: profile?.ssoAvatarUrl,
    };
}

/** The target's membership row, or a ConvexError when they aren't in the album. */
async function requireTargetMembership(ctx: MutationCtx, albumId: Id<'albums'>, profileId: Id<'profiles'>) {
    const membership = await ctx.db.query('albumMembers')
        .withIndex('by_album_profileId', q => q.eq('albumId', albumId).eq('profileId', profileId))
        .first();
    if (!membership || (membership.role as string) === 'host') throw new ConvexError("They aren't in this album");
    return membership;
}

/**
 * Promote a Member to Moderator or demote a Moderator to Member. Host-only
 * (CONTEXT.md permission model), on active members of an active album.
 */
export const setMemberRole = mutation({
    args: {
        albumId: v.id('albums'),
        profileId: v.id('profiles'),
        role: v.union(v.literal('member'), v.literal('moderator')),
    },
    returns: v.null(),
    handler: async (ctx, { albumId, profileId, role }) => {
        const { role: callerRole } = await requireMembership(ctx, albumId);
        if (callerRole !== 'host') throw new ConvexError("Only the host can change roles");

        const album = await ctx.db.get(albumId);
        if (!album) throw new ConvexError("Album not found");
        if (!albumAllowsEdits(album)) throw new ConvexError("Album is read-only");
        if (profileId === album.hostId) throw new ConvexError("The host's role can't be changed");

        const membership = await requireTargetMembership(ctx, albumId, profileId);
        if (!isActiveMembership(membership)) throw new ConvexError("Approve their request first");
        if (membership.role === role) return null;

        await ctx.db.patch(membership._id, { role, updatedAt: Date.now() });
        return null;
    }
})

/**
 * Approve a pending join request (ADR-0003 `autoAccept: false`). Host and
 * Moderators, while the album is active. To decline, use `removeMember`.
 */
export const approveMember = mutation({
    args: { albumId: v.id('albums'), profileId: v.id('profiles') },
    returns: v.null(),
    handler: async (ctx, { albumId, profileId }) => {
        const { profile, role } = await requireMembership(ctx, albumId);
        if (role !== 'host' && role !== 'moderator') throw new ConvexError("You don't have permission to approve requests");

        const album = await ctx.db.get(albumId);
        if (!album) throw new ConvexError("Album not found");
        if (!albumAllowsEdits(album)) throw new ConvexError("Album is no longer accepting new members");

        const membership = await requireTargetMembership(ctx, albumId, profileId);
        if (isActiveMembership(membership)) return null;

        // Legacy role:'pending' rows become plain members.
        await ctx.db.patch(membership._id, {
            role: membership.role === 'moderator' ? 'moderator' : 'member',
            status: 'active',
            updatedAt: Date.now(),
        });

        await notify(ctx, { recipientId: profileId, kind: 'added_to_album', albumId, actorId: profile._id });
        await notify(ctx, {
            recipientId: album.hostId,
            kind: 'member_joined',
            albumId,
            actorId: profileId,
            groupKey: `member_joined:${albumId}`,
        });
        return null;
    }
})

import { ConvexError, v } from "convex/values";
import { MemberRole, Membership } from "../types/Album";
import { internal } from "./_generated/api";
import { internalMutation, mutation, query } from "./_generated/server";
import { albumAllowsEdits } from "./lib/albumLifecycle";
import { deriveEffectiveRole, getMembershipRole, requireMembership, requireProfile } from "./lib/auth";
import { notify } from "./lib/notifications";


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

import { v } from "convex/values";
import { Invitation } from "../types/Invites";
import { getCurrentProfile, getMembershipRole } from "./lib/auth";
import { Id } from "./_generated/dataModel";
import { internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { albumAllowsEdits, albumIsLive } from "./lib/albumLifecycle";
import { notify } from "./lib/notifications";

export const getInviteCode = query({
    args: { albumId: v.id('albums') },
    handler: async (ctx, { albumId }): Promise<string | undefined> => {
        const membership = await getMembershipRole(ctx, albumId);
        if (!membership) throw new Error('Not a member of this album');

        const invite = await ctx.db.query('inviteCodes')
            .withIndex('by_albumId', q => q.eq('albumId', albumId))
            .first();

        return invite?.code;
    }
})

export const openInvite = query({
    args: { code: v.string() },
    handler: async (ctx, { code }): Promise<Invitation | null> => {
        const invite = await ctx.db.query('inviteCodes')
            .withIndex('by_code', q => q.eq('code', code))
            .first();
        if (!invite) return null;

        const album = await ctx.db.get(invite.albumId);
        if (!album || !albumIsLive(album)) throw new Error('Album not found or deleted');

        const sender = await ctx.db.get(invite.createdBy);
        if (!sender) throw new Error('Sender\'s profile not found');

        return {
            albumId: album._id,
            sender: sender.nickname,
            ssoAvatarUrl: sender.ssoAvatarUrl,
            avatarKey: sender.avatarKey,
            title: album.title,
            description: album.description,
            cover: album.cover,
            publicCoverKey: album.publicCoverKey,
            role: invite.role,
            created: album._creationTime,
        }
    }
})

export const acceptInvite = mutation({
    args: {
        code: v.string(),
    },
    handler: async (ctx, { code }) => {
        const invite = await ctx.db.query('inviteCodes')
            .withIndex('by_code', q => q.eq('code', code))
            .first();
        if (!invite) throw new Error('Invalid invite code');

        const profile = await getCurrentProfile(ctx);
        if (!profile) throw new Error('Profile not found');

        const album = await ctx.db.get(invite.albumId);
        if (!album || !albumIsLive(album)) throw new Error('Album not found');
        if (!albumAllowsEdits(album)) throw new Error('Album is no longer accepting new members');

        // ADR-0001: the Host is never a member row.
        if (album.hostId === profile._id) return;

        // Check if user is already a member
        const existingMembership = await ctx.db.query('albumMembers')
            .withIndex('by_album_profileId', q => q.eq('albumId', invite.albumId)
                .eq('profileId', profile._id))
            .first();

        if (existingMembership) return;

        const autoAccept = invite.openInvites ?? true;
        const now = Date.now();

        await ctx.db.insert('albumMembers', {
            albumId: invite.albumId,
            profileId: profile._id,
            role: invite.role,
            status: autoAccept ? 'active' : 'pending',
            joinedAt: now,
            updatedAt: now,
        });

        if (autoAccept) {
            await notify(ctx, {
                recipientId: album.hostId,
                kind: 'member_joined',
                albumId: album._id,
                actorId: profile._id,
                groupKey: `member_joined:${album._id}`,
            });
        }
    }
})

// // --- Internal ---

export const addCode = internalMutation({
    args: {
        code: v.string(),
        createdBy: v.id('profiles'),
        albumId: v.id('albums'),
        role: v.union(
            v.literal('member'),
            v.literal('moderator'),
        ),
        openInvites: v.boolean(),
    }, handler: async (ctx, { code, createdBy, albumId, role, openInvites }): Promise<Id<'inviteCodes'>> => {
        return await ctx.db.insert('inviteCodes', {
            code,
            albumId,
            createdBy,
            role,
            openInvites,
        });
    },
});

export const getInviteByCode = internalQuery({
    args: { code: v.string() },
    handler: async (ctx, { code }) => {
        return await ctx.db.query('inviteCodes')
            .withIndex('by_code', q => q.eq('code', code))
            .first();
    },
});

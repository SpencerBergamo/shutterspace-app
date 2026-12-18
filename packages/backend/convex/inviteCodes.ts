import { ConvexError, v } from "convex/values";
import { Invitation } from "../types/Invites";
import { getCurrentProfile, requireMembership } from "./lib/auth";
import type { MemberRole } from "../types/Album";
import { Id } from "./_generated/dataModel";
import { internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { albumAllowsEdits, albumIsLive } from "./lib/albumLifecycle";
import { notify } from "./lib/notifications";

const INVITE_CODE_LENGTH = 10;
const INVITE_CODE_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

/** ADR-0003: the Host and Moderators may always invite; Members only when the album allows it. */
function canInvite(role: MemberRole, openInvites: boolean) {
    return role === 'host' || role === 'moderator' || (role === 'member' && openInvites);
}

function randomInviteCode() {
    // 64 symbols, so `byte % 64` is unbiased.
    const bytes = new Uint8Array(INVITE_CODE_LENGTH);
    crypto.getRandomValues(bytes);
    let code = '';
    for (const byte of bytes) code += INVITE_CODE_ALPHABET[byte % INVITE_CODE_ALPHABET.length];
    return code;
}

export const getInviteCode = query({
    args: { albumId: v.id('albums') },
    handler: async (ctx, { albumId }): Promise<string | undefined> => {
        // `getMembershipRole` returns 'not-a-member' (truthy) for outsiders, so check membership properly.
        const { role } = await requireMembership(ctx, albumId);
        const album = await ctx.db.get(albumId);
        if (!album || !canInvite(role, album.openInvites)) return undefined;

        const invite = await ctx.db.query('inviteCodes')
            .withIndex('by_albumId', q => q.eq('albumId', albumId))
            .filter(q => q.eq(q.field('role'), 'member'))
            .first();

        return invite?.code;
    }
})

/**
 * The album's shareable member invite code, minted on first use (albums made
 * with `createNewAlbum` start without one). Behind the album ••• → Invite.
 */
export const getOrCreateInviteCode = mutation({
    args: { albumId: v.id('albums') },
    handler: async (ctx, { albumId }): Promise<string> => {
        const { profile, role } = await requireMembership(ctx, albumId);
        const album = await ctx.db.get(albumId);
        if (!album || !albumIsLive(album)) throw new ConvexError('Album not found');
        if (!albumAllowsEdits(album)) throw new ConvexError('This album is no longer accepting new members.');
        if (!canInvite(role, album.openInvites)) {
            throw new ConvexError('Only the host and moderators can invite people to this album.');
        }

        // ADR-0003: links from anyone but the Host carry `member`; this one always does.
        const existing = await ctx.db.query('inviteCodes')
            .withIndex('by_albumId', q => q.eq('albumId', albumId))
            .filter(q => q.eq(q.field('role'), 'member'))
            .first();
        if (existing) return existing.code;

        let code = randomInviteCode();
        while (await ctx.db.query('inviteCodes').withIndex('by_code', q => q.eq('code', code)).first()) {
            code = randomInviteCode();
        }

        await ctx.db.insert('inviteCodes', { code, albumId, createdBy: profile._id, role: 'member' });
        return code;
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

import { ConvexError, v } from "convex/values";
import { isPendingAccountDeletion } from "./lib/accountDeletion";
import { Friend, Friendship, FriendsOverview, ShareCodeConnection } from "../types/Friend";
import { getCurrentProfile, requireProfile } from "./lib/auth";
import { connectionFor, pickFriendship } from "./lib/friendships";
import { Doc, Id } from "./_generated/dataModel";
import { mutation, MutationCtx, query, QueryCtx } from "./_generated/server";

// --------------------
// New: Jan 14, 2026
// --------------------
export const getListOfFriends = query({
    args: {},
    handler: async (ctx): Promise<Friend[]> => {
        const profile = await getCurrentProfile(ctx);
        if (!profile) throw new ConvexError('User not found');

        const sent = await ctx.db.query('friendships')
            .withIndex('by_senderId', q => q.eq('senderId', profile._id))
            .collect();

        const received = await ctx.db.query('friendships')
            .withIndex('by_recipientId', q => q.eq('recipientId', profile._id))
            .collect();

        const combined = [...sent, ...received];
        const filtered = combined.filter(friendship => friendship.status === 'accepted');
        const listOfFriends: Friend[] = (await Promise.all(filtered.map(async (friendship) => {
            const friend = await ctx.db.get(friendship.senderId === profile._id ? friendship.recipientId : friendship.senderId);
            // ADR-0006: accounts awaiting deletion drop out of friend lists (and so out of direct-add).
            if (!friend || isPendingAccountDeletion(friend)) return null;

            return {
                _id: friend._id,
                nickname: friend.nickname,
                ssoAvatarUrl: friend.ssoAvatarUrl,
                avatarKey: friend.avatarKey,
            }
        }))).filter((friend) => friend !== null);

        const sortedByNickname = listOfFriends.sort((a, b) => a.nickname.localeCompare(b.nickname));

        return sortedByNickname;
    }
})

/** Everything the Friends screen shows: friends plus requests in both directions. */
export const getFriendsOverview = query({
    args: {},
    handler: async (ctx): Promise<FriendsOverview> => {
        const me = await requireProfile(ctx);
        const [sent, received] = await Promise.all([
            ctx.db.query('friendships').withIndex('by_senderId', q => q.eq('senderId', me._id)).collect(),
            ctx.db.query('friendships').withIndex('by_recipientId', q => q.eq('recipientId', me._id)).collect(),
        ]);

        // Older data can hold more than one row for a pair; the deciding one wins.
        const byPerson = new Map<Id<'profiles'>, Doc<'friendships'>[]>();
        for (const friendship of [...sent, ...received]) {
            const otherId = friendship.senderId === me._id ? friendship.recipientId : friendship.senderId;
            byPerson.set(otherId, [...(byPerson.get(otherId) ?? []), friendship]);
        }

        const overview: FriendsOverview = { friends: [], incoming: [], outgoing: [] };
        for (const [otherId, rows] of byPerson) {
            const friendship = pickFriendship(rows)!;
            const connection = connectionFor(friendship, me._id);
            if (connection !== 'friends' && connection !== 'incoming' && connection !== 'outgoing') continue;

            const other = await ctx.db.get(otherId);
            // ADR-0006: accounts awaiting deletion drop out of friend lists.
            if (!other || isPendingAccountDeletion(other)) continue;

            overview[connection === 'friends' ? 'friends' : connection].push({
                _id: other._id,
                nickname: other.nickname,
                ssoAvatarUrl: other.ssoAvatarUrl,
                avatarKey: other.avatarKey,
                friendshipId: friendship._id,
                updatedAt: friendship.updatedAt,
            });
        }

        overview.friends.sort((a, b) => a.nickname.localeCompare(b.nickname));
        overview.incoming.sort((a, b) => b.updatedAt - a.updatedAt);
        overview.outgoing.sort((a, b) => b.updatedAt - a.updatedAt);
        return overview;
    }
});

/** Requests waiting on the caller, for the home screen's Friends badge. */
export const incomingRequestCount = query({
    args: {},
    handler: async (ctx): Promise<number> => {
        const me = await getCurrentProfile(ctx);
        if (!me) return 0;
        const received = await ctx.db.query('friendships')
            .withIndex('by_recipientId', q => q.eq('recipientId', me._id))
            .collect();
        return received.filter(f => f.status === 'pending').length;
    }
});

/** The profile behind a share link, and where the caller stands with them. */
export const getConnectionByShareCode = query({
    args: { code: v.string() },
    handler: async (ctx, { code }): Promise<{ profile: Friend; connection: ShareCodeConnection } | null> => {
        const me = await requireProfile(ctx);
        const target = await profileByShareCode(ctx, code);
        if (!target) return null;

        const profile: Friend = {
            _id: target._id,
            nickname: target.nickname,
            ssoAvatarUrl: target.ssoAvatarUrl,
            avatarKey: target.avatarKey,
        };
        if (target._id === me._id) return { profile, connection: 'self' };

        const existing = await friendshipBetween(ctx, me._id, target._id);
        return { profile, connection: connectionFor(existing, me._id) };
    }
});

export const getAllFriendships = query({
    args: {},
    handler: async (ctx): Promise<Friendship[]> => {
        const profile = await getCurrentProfile(ctx);
        if (!profile) throw new ConvexError('User not found');

        const sent = await ctx.db.query('friendships')
            .withIndex('by_senderId', q => q.eq('senderId', profile._id))
            .collect();

        const received = await ctx.db.query('friendships')
            .withIndex('by_recipientId', q => q.eq('recipientId', profile._id))
            .collect();

        // Combine sent and received friendships into a single array and add direction to each friendship
        const combined = [
            ...sent.map(f => ({ ...f, direction: 'sent' as const })),
            ...received.map(f => ({ ...f, direction: 'received' as const })),
        ];

        // Sort the combined array by priority and updatedAt
        return combined.sort((a, b) => {
            const priorityMap = {
                // High priority (top)
                pending: 2,
                rejectedBy: 2,

                // Low priority (bottom)
                rejected: 0,
                blocked: 0,

                // Medium priority (middle)
                accepted: 1,
            };

            // Determine status priority for each friendship based on direction and status
            const statusA = a.direction === 'received' && a.status === 'rejected'
                ? 'rejectedBy'
                : a.direction === 'sent' && a.status === 'rejected'
                    ? 'rejected'
                    : a.status;

            const statusB = b.direction === 'received' && b.status === 'rejected'
                ? 'rejectedBy'
                : a.direction === 'sent' && a.status === 'rejected'
                    ? 'rejected'
                    : a.status;

            const priorityDiff = priorityMap[statusA] - priorityMap[statusB];

            if (priorityDiff !== 0) return priorityDiff;

            return (b.updatedAt ?? 0) - (a.updatedAt ?? 0);
        })

    }
})


// --------------------
// OLD
// --------------------

export const getFriendships = query({
    args: {}, handler: async (ctx): Promise<Friendship[]> => {
        const profile = await getCurrentProfile(ctx);
        if (!profile) throw new ConvexError('User not found');

        const sent = await ctx.db.query('friendships')
            .withIndex('by_senderId', q => q.eq('senderId', profile._id))
            .collect();

        const received = await ctx.db.query('friendships')
            .withIndex('by_recipientId', q => q.eq('recipientId', profile._id))
            .collect();

        const chronologicallySorted = [...sent, ...received].sort((a, b) => b.createdAt! - a.createdAt!);
        return chronologicallySorted as Friendship[];
    }
})

export const getFriendByFriendshipId = query({
    args: {
        friendshipId: v.id('friendships'),
    }, handler: async (ctx, { friendshipId }): Promise<Friend | null> => {
        const profile = await getCurrentProfile(ctx);
        if (!profile) return null;

        const friendship = await ctx.db.get(friendshipId);
        if (!friendship) return null;

        if (friendship.senderId !== profile._id && friendship.recipientId !== profile._id) throw new Error("You are not a part of this friendship");

        const friendId = friendship.senderId === profile._id ? friendship.recipientId : friendship.senderId;
        const friend = await ctx.db.get(friendId);
        if (!friend) return null;

        return {
            _id: friend._id,
            nickname: friend.nickname,
            ssoAvatarUrl: friend.ssoAvatarUrl,
            avatarKey: friend.avatarKey,
        }

    }
})

/**
 * Friendships are invite-only (CONTEXT.md → Share code): the only way to reach
 * someone is a share code they handed out, so there is no request-by-profile-id.
 */
export const sendFriendRequestByShareCode = mutation({
    args: { code: v.string() },
    handler: async (ctx, { code }): Promise<ShareCodeConnection> => {
        const me = await requireProfile(ctx);
        const target = await profileByShareCode(ctx, code);
        if (!target) throw new ConvexError("This link doesn't work anymore. Ask for a new one.");
        if (target._id === me._id) throw new ConvexError("That's your own code.");

        const existing = await friendshipBetween(ctx, me._id, target._id);
        const now = Date.now();

        switch (connectionFor(existing, me._id)) {
            case 'friends':
            case 'outgoing':
                return connectionFor(existing, me._id);
            case 'unavailable':
                throw new ConvexError("You can't add this person.");
            case 'incoming':
                // They already asked us: scanning their code back is a yes.
                await ctx.db.patch(existing!._id, { status: 'accepted', updatedAt: now });
                return 'friends';
            default:
                break;
        }

        if (existing) {
            // A removed or declined friendship starts over as a fresh request from us.
            await ctx.db.patch(existing._id, {
                senderId: me._id,
                recipientId: target._id,
                status: 'pending',
                updatedAt: now,
            });
        } else {
            await ctx.db.insert('friendships', {
                senderId: me._id,
                recipientId: target._id,
                status: 'pending',
                createdAt: now,
                updatedAt: now,
            });
        }
        return 'outgoing';
    }
});

/** Accept or decline a request sent to the caller. */
export const respondToFriendRequest = mutation({
    args: {
        friendshipId: v.id('friendships'),
        accept: v.boolean(),
    },
    handler: async (ctx, { friendshipId, accept }) => {
        const me = await requireProfile(ctx);
        const friendship = await ctx.db.get(friendshipId);
        if (!friendship || friendship.recipientId !== me._id || friendship.status !== 'pending') {
            throw new ConvexError('This request is no longer available.');
        }

        await ctx.db.patch(friendshipId, {
            status: accept ? 'accepted' : 'rejected',
            updatedAt: Date.now(),
        });
    }
});

/** Unfriend, or cancel a request the caller sent. Either side may end it. */
export const removeFriend = mutation({
    args: {
        friendshipId: v.id('friendships'),
    },
    handler: async (ctx, { friendshipId }) => {
        const me = await requireProfile(ctx);
        const friendship = await ctx.db.get(friendshipId);
        if (!friendship || (friendship.senderId !== me._id && friendship.recipientId !== me._id)) {
            throw new ConvexError('Friend not found.');
        }
        // A block isn't lifted by "removing" it.
        if (friendship.status === 'blocked' || friendship.status === 'rejected') return;

        await ctx.db.patch(friendshipId, {
            status: 'rejected',
            updatedAt: Date.now(),
        });
    }
})

export const blockFriend = mutation({
    args: {
        friendshipId: v.id('friendships'),
    },
    handler: async (ctx, { friendshipId }) => {
        const profile = await getCurrentProfile(ctx);
        if (!profile) return null;

        const friendship = await ctx.db.get(friendshipId);
        if (!friendship) return null;

        if (friendship.senderId !== profile._id && friendship.recipientId !== profile._id) return null;

        await ctx.db.patch(friendshipId, {
            status: 'blocked',
            updatedAt: Date.now(),
        });
    }
});

// --------------------
// Helpers
// --------------------

type Ctx = QueryCtx | MutationCtx;

/** A share code's owner, unless the code is unknown or the account is being deleted (ADR-0006). */
async function profileByShareCode(ctx: Ctx, code: string): Promise<Doc<'profiles'> | null> {
    const trimmed = code.trim();
    if (!trimmed) return null;
    const profile = await ctx.db.query('profiles')
        .withIndex('by_shareCode', q => q.eq('shareCode', trimmed))
        .first();
    if (!profile || isPendingAccountDeletion(profile)) return null;
    return profile;
}

/** The friendship row between two profiles, in either direction (the most significant, if older data has several). */
async function friendshipBetween(ctx: Ctx, a: Id<'profiles'>, b: Id<'profiles'>): Promise<Doc<'friendships'> | null> {
    const [ab, ba] = await Promise.all([
        ctx.db.query('friendships').withIndex('by_senderId', q => q.eq('senderId', a))
            .filter(q => q.eq(q.field('recipientId'), b)).collect(),
        ctx.db.query('friendships').withIndex('by_senderId', q => q.eq('senderId', b))
            .filter(q => q.eq(q.field('recipientId'), a)).collect(),
    ]);
    return pickFriendship([...ab, ...ba]);
}

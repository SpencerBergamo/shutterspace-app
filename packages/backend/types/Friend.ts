import { Id } from "../convex/_generated/dataModel";

export type FriendshipStatus = 'pending' | 'accepted' | 'blocked' | 'rejected';

export interface Friendship {
    _id: Id<'friendships'>;
    _creationTime: number;
    senderId: Id<'profiles'>;
    recipientId: Id<'profiles'>;
    status: FriendshipStatus;
    createdAt?: number;
    updatedAt: number;
}

export interface Friend {
    _id: Id<'profiles'>;
    nickname: string;
    ssoAvatarUrl?: string;
    avatarKey?: string;
}

/** A friend or friend request, as the Friends screen lists it. */
export interface FriendEntry extends Friend {
    friendshipId: Id<'friendships'>;
    /** When the friendship (or request) last changed, epoch ms. */
    updatedAt: number;
}

export interface FriendsOverview {
    friends: FriendEntry[];
    /** Requests waiting on the caller to accept or decline. */
    incoming: FriendEntry[];
    /** Requests the caller sent that haven't been answered. */
    outgoing: FriendEntry[];
}

/** Where the caller stands with the owner of a share code. */
export type ShareCodeConnection =
    | 'self'
    | 'none'
    | 'friends'
    | 'outgoing'
    | 'incoming'
    | 'unavailable';

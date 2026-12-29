import type { FriendEntry, FriendsOverview } from "@shutterspace/backend/types/Friend";

export interface FriendsListProps {
    overview: FriendsOverview;
    /** Asks for the removal; the caller confirms it before anything is deleted. */
    onRemove: (friend: FriendEntry) => void;
    onAccept: (request: FriendEntry) => void;
    onDecline: (request: FriendEntry) => void;
    onCancelRequest: (request: FriendEntry) => void;
}

import type { ShareCodeConnection } from "../../types/Friend";
import type { Doc, Id } from "../_generated/dataModel";

type FriendshipRow = Pick<Doc<"friendships">, "senderId" | "status" | "updatedAt">;

const STATUS_WEIGHT: Record<Doc<"friendships">["status"], number> = {
    blocked: 3,
    accepted: 2,
    pending: 1,
    rejected: 0,
};

/** Older data can hold several rows for one pair: the one that decides their relationship. */
export function pickFriendship<T extends FriendshipRow>(rows: T[]): T | null {
    const sorted = [...rows].sort(
        (a, b) => STATUS_WEIGHT[b.status] - STATUS_WEIGHT[a.status] || b.updatedAt - a.updatedAt,
    );
    return sorted[0] ?? null;
}

/** Where `me` stands with the other side of a friendship row. */
export function connectionFor(friendship: FriendshipRow | null, me: Id<"profiles">): ShareCodeConnection {
    if (!friendship) return "none";
    switch (friendship.status) {
        case "accepted": return "friends";
        case "blocked": return "unavailable";
        case "pending": return friendship.senderId === me ? "outgoing" : "incoming";
        case "rejected": return "none";
    }
}

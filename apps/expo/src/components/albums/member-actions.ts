import type { MemberRole, RosterEntry } from "@shutterspace/backend/types/Album";

export type MemberAction = "approve" | "decline" | "promote" | "demote" | "remove";

/**
 * What the viewer may do to one person on Manage Members (CONTEXT.md permission
 * model): Host and Moderators approve or decline requests; only the Host
 * promotes and demotes; removal is ranked (Moderators remove Members only).
 * Nobody acts on the Host or on themselves (they Leave instead). Approving and
 * role changes need an active album; removal works in any state.
 */
export function memberActions(
    viewerRole: MemberRole | undefined,
    target: RosterEntry,
    isSelf: boolean,
    readOnly: boolean,
): MemberAction[] {
    const isHost = viewerRole === "host";
    const canManage = isHost || viewerRole === "moderator";
    if (!canManage || isSelf || target.role === "host") return [];

    if (target.status === "pending") return readOnly ? ["decline"] : ["approve", "decline"];

    const actions: MemberAction[] = [];
    if (isHost && !readOnly) actions.push(target.role === "moderator" ? "demote" : "promote");
    if (isHost || target.role === "member") actions.push("remove");
    return actions;
}

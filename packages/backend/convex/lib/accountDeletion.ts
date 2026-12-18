import { Doc } from "../_generated/dataModel";
import { PURGE_DELAY_MS } from "./albumLifecycle";

/**
 * True while an account waits out its 30-day deletion grace period (ADR-0006).
 * Such accounts are hidden from discovery (friend lists, share codes); their
 * content stays visible in shared albums until the purge removes it.
 */
export function isPendingAccountDeletion(profile: Pick<Doc<"profiles">, "deletionScheduledAt">): boolean {
    return profile.deletionScheduledAt !== undefined;
}

/**
 * Whether a session may cancel a pending deletion: only a sign-in made after the
 * request (Firebase `auth_time`, in seconds) counts, so a session already open on
 * another device can't undo it. A missing `auth_time` is allowed rather than
 * locking the user out of keeping their account.
 */
export function signInCanCancelDeletion(authTimeSeconds: unknown, deletionScheduledAt: number): boolean {
    if (typeof authTimeSeconds !== "number") return true;
    const requestedAt = deletionScheduledAt - PURGE_DELAY_MS;
    return authTimeSeconds * 1000 > requestedAt;
}

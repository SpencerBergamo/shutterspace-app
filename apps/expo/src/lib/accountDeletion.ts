/**
 * Set while this device is requesting account deletion, between the request and
 * signing out. Without it the home layout would see the profile's new
 * `deletionScheduledAt` and immediately cancel the deletion as if the user had
 * just signed back in (ADR-0006).
 */
let requestInProgress = false;

export function markAccountDeletionRequested(inProgress: boolean) {
    requestInProgress = inProgress;
}

export function isAccountDeletionRequestInProgress(): boolean {
    return requestInProgress;
}

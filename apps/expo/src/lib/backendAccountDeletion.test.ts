import {
    isPendingAccountDeletion,
    signInCanCancelDeletion,
} from "@shutterspace/backend/convex/lib/accountDeletion";
import { PURGE_DELAY_MS } from "@shutterspace/backend/convex/lib/albumLifecycle";

const REQUESTED_AT = Date.UTC(2026, 11, 18, 12);
const SCHEDULED_AT = REQUESTED_AT + PURGE_DELAY_MS;
const seconds = (ms: number) => Math.floor(ms / 1000);

describe("isPendingAccountDeletion", () => {
    it("is true only while a deletion is scheduled", () => {
        expect(isPendingAccountDeletion({ deletionScheduledAt: SCHEDULED_AT })).toBe(true);
        expect(isPendingAccountDeletion({ deletionScheduledAt: undefined })).toBe(false);
    });
});

describe("signInCanCancelDeletion", () => {
    it("lets a sign-in made after the request cancel it", () => {
        expect(signInCanCancelDeletion(seconds(REQUESTED_AT + 60_000), SCHEDULED_AT)).toBe(true);
    });

    it("refuses a session that was already open when deletion was requested", () => {
        expect(signInCanCancelDeletion(seconds(REQUESTED_AT - 60_000), SCHEDULED_AT)).toBe(false);
        expect(signInCanCancelDeletion(seconds(REQUESTED_AT), SCHEDULED_AT)).toBe(false);
    });

    it("allows the cancel when the token has no auth_time", () => {
        expect(signInCanCancelDeletion(undefined, SCHEDULED_AT)).toBe(true);
        expect(signInCanCancelDeletion("soon", SCHEDULED_AT)).toBe(true);
    });
});

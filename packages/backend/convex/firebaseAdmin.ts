"use node";

import { v } from "convex/values";
import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { internalAction } from "./_generated/server";

/**
 * Firebase Admin, for what the client SDK can't do: deleting a user's Firebase
 * Auth account at the end of account deletion (ADR-0006), when they're signed out.
 *
 * Needs the `FIREBASE_SERVICE_ACCOUNT` Convex env var: the service-account JSON
 * key of the `shutterspace-eb637` project (Firebase console → Project settings →
 * Service accounts → Generate new private key), pasted as one string.
 */
function adminApp(): App {
    const existing = getApps()[0];
    if (existing) return existing;

    const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT is not set");
    return initializeApp({ credential: cert(JSON.parse(raw)) });
}

/** Delete a Firebase Auth user. An already-deleted user counts as done, so purges can retry. */
export const deleteFirebaseUser = internalAction({
    args: { uid: v.string() },
    handler: async (_ctx, { uid }) => {
        try {
            await getAuth(adminApp()).deleteUser(uid);
        } catch (error) {
            if ((error as { code?: string }).code === "auth/user-not-found") return;
            throw error;
        }
    },
});

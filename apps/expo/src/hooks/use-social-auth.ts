import { api } from "@shutterspace/backend/convex/_generated/api";
import { AppleAuthProvider, getAuth, GoogleAuthProvider, signInWithCredential } from "@react-native-firebase/auth";
import { GoogleSignin, isSuccessResponse } from "@react-native-google-signin/google-signin";
import { useMutation } from "convex/react";
import * as AppleAuthentication from "expo-apple-authentication";
import * as Crypto from "expo-crypto";
import { useState } from "react";
import { Alert } from "react-native";

export type SocialProvider = "apple" | "google";

function isAppleCancel(e: unknown) {
    return typeof e === "object" && e !== null && "code" in e && e.code === "ERR_REQUEST_CANCELED";
}

/**
 * Apple and Google sign-in, shared by the welcome, sign-in and sign-up screens.
 * `createNewProfile` runs after every SSO sign-in: it's a no-op for an existing
 * profile and creates one for a first-time user, whichever screen they came from.
 */
export function useSocialAuth() {
    const [busy, setBusy] = useState<SocialProvider | null>(null);
    const createNewProfile = useMutation(api.profile.createNewProfile);

    async function signInWithApple() {
        if (busy) return;
        setBusy("apple");
        try {
            if (!(await AppleAuthentication.isAvailableAsync())) {
                Alert.alert("Apple sign-in unavailable", "Sign in with Apple isn't available on this device.");
                return;
            }

            const rawNonce = Crypto.randomUUID();
            const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);

            const response = await AppleAuthentication.signInAsync({
                requestedScopes: [
                    AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
                    AppleAuthentication.AppleAuthenticationScope.EMAIL,
                ],
                nonce: hashedNonce,
            });
            if (!response.identityToken) throw new Error("No identity token");

            const credential = AppleAuthProvider.credential(response.identityToken, rawNonce);
            await signInWithCredential(getAuth(), credential);

            const name = [response.fullName?.givenName, response.fullName?.familyName].filter(Boolean).join(" ");
            await createNewProfile({ nickname: name || undefined, authProvider: "apple" });
        } catch (e) {
            if (isAppleCancel(e)) return;
            console.error("Apple auth failed", e);
            Alert.alert("Couldn't sign in with Apple", "Check your connection and try again.");
        } finally {
            setBusy(null);
        }
    }

    async function signInWithGoogle() {
        if (busy) return;
        setBusy("google");
        try {
            const result = await GoogleSignin.signIn();
            if (!isSuccessResponse(result)) return; // user cancelled
            if (!result.data.idToken) throw new Error("No ID token");

            const credential = GoogleAuthProvider.credential(result.data.idToken);
            await signInWithCredential(getAuth(), credential);

            await createNewProfile({
                ssoAvatar: result.data.user.photo ?? undefined,
                nickname: result.data.user.name ?? undefined,
                authProvider: "google",
            });
        } catch (e) {
            console.error("Google auth failed", e);
            Alert.alert("Couldn't sign in with Google", "Check your connection and try again.");
        } finally {
            setBusy(null);
        }
    }

    return { busy, signInWithApple, signInWithGoogle };
}

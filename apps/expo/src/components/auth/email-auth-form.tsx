import { api } from "@shutterspace/backend/convex/_generated/api";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { passwordRules, validateEmail, validatePassword } from "@/src/utils/validators";
import { createUserWithEmailAndPassword, getAuth, signInWithEmailAndPassword } from "@react-native-firebase/auth";
import { useMutation } from "convex/react";
import { useEffect, useRef } from "react";
import { Controller, useForm } from "react-hook-form";
import { Alert, TextInput, View } from "react-native";
import { AuthButton } from "./auth-button";
import { AuthTextField } from "./auth-text-field";

export type EmailAuthMode = "sign-in" | "sign-up";

type FormData = { email: string; password: string };

const FIREBASE_MESSAGES: Record<string, string> = {
    "auth/invalid-credential": "That email and password don't match. Check them and try again.",
    "auth/wrong-password": "That email and password don't match. Check them and try again.",
    "auth/user-not-found": "There's no account for that email. Create one instead.",
    "auth/email-already-in-use": "An account already exists for that email. Sign in instead.",
    "auth/weak-password": "Choose a stronger password: at least 8 characters with a number and both cases.",
    "auth/invalid-email": "Enter a valid email address.",
    "auth/too-many-requests": "Too many attempts. Wait a moment, then try again.",
    "auth/network-request-failed": "You're offline. Check your connection and try again.",
};

function messageFor(e: unknown, mode: EmailAuthMode) {
    const code = typeof e === "object" && e !== null && "code" in e ? String(e.code) : "";
    return FIREBASE_MESSAGES[code]
        ?? (mode === "sign-in" ? "Couldn't sign in. Try again." : "Couldn't create your account. Try again.");
}

export function EmailAuthForm({ mode, autoFocus = true }: { mode: EmailAuthMode; autoFocus?: boolean }) {
    const { colors } = useAppTheme();
    const emailRef = useRef<TextInput>(null);
    const passwordRef = useRef<TextInput>(null);
    const createNewProfile = useMutation(api.profile.createNewProfile);

    const { control, handleSubmit, formState: { errors, isValid, isSubmitting } } = useForm<FormData>({
        mode: "onChange",
        defaultValues: { email: "", password: "" },
    });

    useEffect(() => {
        if (!autoFocus) return;
        // Wait for the push / sheet presentation to settle before raising the keyboard.
        const t = setTimeout(() => emailRef.current?.focus(), 600);
        return () => clearTimeout(t);
    }, [autoFocus]);

    async function submit({ email, password }: FormData) {
        try {
            if (mode === "sign-in") {
                await signInWithEmailAndPassword(getAuth(), email.trim(), password);
            } else {
                const { user } = await createUserWithEmailAndPassword(getAuth(), email.trim(), password);
                await createNewProfile({
                    nickname: user.displayName ?? email.split("@")[0],
                    authProvider: "email",
                });
            }
        } catch (e) {
            console.warn(`Email ${mode} failed`, e);
            Alert.alert(mode === "sign-in" ? "Couldn't sign in" : "Couldn't create account", messageFor(e, mode));
        }
    }

    const onSubmit = handleSubmit(submit);

    return (
        <View style={{ gap: 4 }}>
            <Controller
                control={control}
                name="email"
                rules={{ validate: validateEmail }}
                render={({ field: { onChange, onBlur, value } }) => (
                    <AuthTextField
                        ref={emailRef}
                        label="Email"
                        placeholder="you@example.com"
                        value={value}
                        onChangeText={onChange}
                        onBlur={onBlur}
                        error={errors.email?.message}
                        autoComplete="email"
                        textContentType="emailAddress"
                        keyboardType="email-address"
                        returnKeyType="next"
                        submitBehavior="submit"
                        onSubmitEditing={() => passwordRef.current?.focus()}
                    />
                )}
            />
            <Controller
                control={control}
                name="password"
                rules={{ validate: validatePassword }}
                render={({ field: { onChange, onBlur, value } }) => (
                    <AuthTextField
                        ref={passwordRef}
                        label="Password"
                        placeholder={mode === "sign-up" ? "At least 8 characters" : "Your password"}
                        secret
                        value={value}
                        onChangeText={onChange}
                        onBlur={onBlur}
                        error={errors.password?.message}
                        autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
                        textContentType={mode === "sign-in" ? "password" : "newPassword"}
                        passwordRules={mode === "sign-up" ? passwordRules : undefined}
                        returnKeyType="go"
                        onSubmitEditing={onSubmit}
                    />
                )}
            />
            <AuthButton
                label={mode === "sign-in" ? "Sign in" : "Create account"}
                onPress={onSubmit}
                loading={isSubmitting}
                disabled={!isValid}
                background={colors.primary}
                foreground="#FFFFFF"
            />
        </View>
    );
}

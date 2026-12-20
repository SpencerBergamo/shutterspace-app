import { api } from "@shutterspace/backend/convex/_generated/api";
import { useMutation, useQuery } from "convex/react";
import { useEffect, useRef } from "react";

export { shareProfileUrl } from "./shareCodeLink";

/**
 * The signed-in profile's share code. Profiles get one on first use, so this
 * creates it when missing; undefined until it exists.
 */
export function useMyShareCode(): string | undefined {
    const profile = useQuery(api.profile.getUserProfile);
    const ensureShareCode = useMutation(api.shareCodes.ensureShareCode);
    const requested = useRef(false);

    useEffect(() => {
        if (!profile || profile.shareCode || requested.current) return;
        requested.current = true;
        ensureShareCode().catch((error: unknown) => {
            requested.current = false;
            console.error("Couldn't create share code:", error);
        });
    }, [profile, ensureShareCode]);

    return profile?.shareCode;
}

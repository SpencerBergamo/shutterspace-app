import { api } from "@shutterspace/backend/convex/_generated/api";
import type { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import { useMutation, useQuery } from "convex/react";
import { useEffect, useRef } from "react";

/**
 * The album's member invite code, for viewers who may invite (ADR-0003).
 * Albums get one on first use, so this creates it when missing. Undefined until
 * it exists, and always while `enabled` is false.
 */
export function useAlbumInviteCode(albumId: Id<"albums">, enabled: boolean): string | undefined {
    const code = useQuery(api.inviteCodes.getInviteCode, enabled ? { albumId } : "skip");
    const getOrCreate = useMutation(api.inviteCodes.getOrCreateInviteCode);
    const requested = useRef(false);

    useEffect(() => {
        // `undefined` while loading; `null` once loaded with no code yet.
        if (!enabled || code !== null || requested.current) return;
        requested.current = true;
        getOrCreate({ albumId }).catch((error: unknown) => {
            requested.current = false;
            console.error("Couldn't create invite code:", error);
        });
    }, [enabled, code, albumId, getOrCreate]);

    return enabled ? (code ?? undefined) : undefined;
}

import { isAlbumPendingDeletion } from "@/src/lib/albumDeletion";
import { isAlbumReadOnly } from "@/src/lib/albumSort";
import { api } from "@shutterspace/backend/convex/_generated/api";
import type { Album, MemberRole } from "@shutterspace/backend/types/Album";
import { useMutation } from "convex/react";
import { ConvexError } from "convex/values";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Platform, Share } from "react-native";

const INVITE_BASE_URL = "https://shutterspace.app/invite/";

function errorMessage(error: unknown) {
    return error instanceof ConvexError ? String(error.data) : "Please try again.";
}

function leaveScreen() {
    if (router.canGoBack()) router.back();
    else router.replace("/(home)");
}

/**
 * The album's actions (shown in the info sheet) and who gets them:
 * - Invite: Host and Moderators, and Members when the album has `openInvites` (ADR-0003).
 * - Edit: Host and Moderators (CONTEXT.md permission model).
 * - Manage Members: Host and Moderators, in any album state (removal still works
 *   once it's read-only; the screen hides approving and role changes then).
 * - Lifecycle (ADR-0005), each behind a confirmation: the Host deletes (30-day
 *   notice to members) or restores; everyone else can delete their own data or
 *   leave, keeping or removing it.
 * Invite and Edit are hidden once the album is read-only (archived or pending deletion).
 */
export function useAlbumActions(album: Album | null | undefined, role: MemberRole | undefined) {
    const deleteAlbum = useMutation(api.albums.deleteAlbum);
    const restoreAlbum = useMutation(api.albums.restoreAlbum);
    const leaveAlbum = useMutation(api.albumMembers.leaveAlbum);
    const deleteMyAlbumData = useMutation(api.albumMembers.deleteMyAlbumData);
    const getOrCreateInviteCode = useMutation(api.inviteCodes.getOrCreateInviteCode);
    const [inviting, setInviting] = useState(false);

    const isHost = role === "host";
    const isModerator = role === "moderator";
    const isMember = role === "member" || role === "moderator";
    const pendingDeletion = album ? isAlbumPendingDeletion(album) : false;
    const readOnly = album ? isAlbumReadOnly(album) : true;
    const canEdit = !readOnly && (isHost || isModerator);
    // Everyone in the album may upload while it's active (CONTEXT.md permission model).
    const canUpload = !readOnly && (isHost || isMember);
    const canManageMembers = isHost || isModerator;
    const canInvite = !readOnly && (isHost || isModerator || (role === "member" && !!album?.openInvites));

    const showEdit = () => {
        if (!album) return;
        router.push(`/(home)/album/${album._id}/settings`);
    };

    const showMembers = () => {
        if (!album) return;
        router.push(`/(home)/album/${album._id}/members`);
    };

    const invite = async () => {
        if (!album || inviting) return;
        setInviting(true);
        try {
            const code = await getOrCreateInviteCode({ albumId: album._id });
            const url = `${INVITE_BASE_URL}${code}`;
            const message = `Join "${album.title}" on Shutterspace`;
            // iOS shares `url` as its own item; Android only sends `message`.
            await Share.share(
                Platform.OS === "ios" ? { message, url } : { message: `${message}: ${url}` },
                { subject: message },
            );
        } catch (error) {
            Alert.alert("Couldn't Create Invite", errorMessage(error));
        } finally {
            setInviting(false);
        }
    };

    const confirmDeleteAlbum = () => {
        if (!album) return;
        Alert.alert(
            `Delete "${album.title}"?`,
            "Members will be notified and can still view and save their photos for 30 days. "
                + "You can restore the album until then. After that, everything in it is deleted for good.",
            [
                { text: "Cancel", style: "cancel" },
                {
                    text: "Delete Album",
                    style: "destructive",
                    onPress: () => {
                        deleteAlbum({ albumId: album._id })
                            .then(() => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success))
                            .catch((error: unknown) => Alert.alert("Couldn't Delete Album", errorMessage(error)));
                    },
                },
            ],
        );
    };

    const restore = () => {
        if (!album) return;
        restoreAlbum({ albumId: album._id })
            .then(() => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success))
            .catch((error: unknown) => Alert.alert("Couldn't Restore Album", errorMessage(error)));
    };

    const confirmDeleteMyData = () => {
        if (!album) return;
        Alert.alert(
            "Delete Your Data?",
            `Everything you've added to "${album.title}" (photos, videos, comments and reactions) will be permanently deleted. You'll stay in the album.`,
            [
                { text: "Cancel", style: "cancel" },
                {
                    text: "Delete My Data",
                    style: "destructive",
                    onPress: () => {
                        deleteMyAlbumData({ albumId: album._id })
                            .then(() => Alert.alert("Deleting Your Data", "Your photos and activity are being removed from this album."))
                            .catch((error: unknown) => Alert.alert("Couldn't Delete Your Data", errorMessage(error)));
                    },
                },
            ],
        );
    };

    const confirmLeave = () => {
        if (!album) return;
        const leave = (removeData: boolean) => {
            leaveAlbum({ albumId: album._id, removeData })
                .then(() => {
                    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                    leaveScreen();
                })
                .catch((error: unknown) => Alert.alert("Couldn't Leave Album", errorMessage(error)));
        };

        Alert.alert(
            `Leave "${album.title}"?`,
            "You can keep what you've added for the other members, or delete your photos, videos, comments and reactions from the album.",
            [
                { text: "Leave & Keep My Photos", onPress: () => leave(false) },
                { text: "Leave & Delete My Photos", style: "destructive", onPress: () => leave(true) },
                { text: "Cancel", style: "cancel" },
            ],
        );
    };

    return {
        isHost,
        isMember,
        pendingDeletion,
        canEdit,
        canInvite,
        canUpload,
        canManageMembers,
        showEdit,
        showMembers,
        invite,
        confirmDeleteAlbum,
        restore,
        confirmDeleteMyData,
        confirmLeave,
    };
}

import Avatar from "@/src/components/Avatar";
import PlatformIcon from "@/src/components/PlatformIcon/platform-icon";
import { toolbarIcon } from "@/src/components/PlatformIcon/toolbar-icon";
import { ModalToolbar } from "@/src/components/toolbars";
import type { PlatformIconName } from "@/src/components/PlatformIcon/platform-icon.types";
import { AlbumErrorBoundary } from "@/src/components/albums/album-route";
import { memberActions, type MemberAction } from "@/src/components/albums/member-actions";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { isAlbumReadOnly } from "@/src/lib/albumSort";
import { MenuView, type MenuAction } from "@expo/ui/community/menu";
import { api } from "@shutterspace/backend/convex/_generated/api";
import type { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import type { RosterEntry } from "@shutterspace/backend/types/Album";
import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { Fragment, type ReactNode } from "react";
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from "react-native";

export { AlbumErrorBoundary as ErrorBoundary };

const AVATAR_SIZE = 40;
const ROLE_ORDER: Record<RosterEntry["role"], number> = { host: 0, moderator: 1, member: 2 };
const ROLE_LABEL: Record<RosterEntry["role"], string> = { host: "Host", moderator: "Moderator", member: "Member" };

function errorMessage(error: unknown) {
    return error instanceof ConvexError ? String(error.data) : "Please try again.";
}

function displayName(entry: RosterEntry) {
    return entry.nickname ?? "Deleted user";
}

/** Opened from the album's info sheet → Manage Members. */
export default function ManageMembersScreen() {
    const { colors } = useAppTheme();
    const { id } = useLocalSearchParams<{ id: string }>();
    const albumId = id as Id<"albums">;
    const album = useQuery(api.albums.queryAlbum, { albumId });
    const role = useQuery(api.albumMembers.getMembership, { albumId });
    const roster = useQuery(api.albumMembers.getRoster, { albumId });
    const me = useQuery(api.profile.getUserProfile);

    const approveMember = useMutation(api.albumMembers.approveMember);
    const removeMember = useMutation(api.albumMembers.removeMember);
    const setMemberRole = useMutation(api.albumMembers.setMemberRole);

    const closeButton = (
        <ModalToolbar dismiss={{ kind: "close", onPress: () => router.back() }} />
    );

    if (album === undefined || roster === undefined || role === undefined) {
        return (
            <>
                {closeButton}
                <View style={[styles.center, { backgroundColor: colors.background }]}>
                    <ActivityIndicator color={colors.caption} />
                </View>
            </>
        );
    }

    if (album === null) {
        return (
            <>
                {closeButton}
                <View style={[styles.center, { backgroundColor: colors.background, padding: 32 }]}>
                    <Text selectable style={{ color: colors.caption, fontSize: 16, textAlign: "center" }}>
                        Album not found or you do not have access.
                    </Text>
                </View>
            </>
        );
    }

    const readOnly = isAlbumReadOnly(album);
    const requests = roster
        .filter((entry) => entry.status === "pending")
        .sort((a, b) => (a.joinedAt ?? 0) - (b.joinedAt ?? 0));
    const members = roster
        .filter((entry) => entry.status === "active")
        .sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role] || displayName(a).localeCompare(displayName(b)));

    const run = (promise: Promise<unknown>, failureTitle: string) => {
        promise
            .then(() => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success))
            .catch((error: unknown) => Alert.alert(failureTitle, errorMessage(error)));
    };

    const onAction = (entry: RosterEntry, action: MemberAction) => {
        const name = displayName(entry);
        const args = { albumId, profileId: entry.profileId };
        switch (action) {
            case "approve":
                run(approveMember(args), "Couldn't Approve Request");
                break;
            case "decline":
                run(removeMember(args), "Couldn't Decline Request");
                break;
            case "promote":
                run(setMemberRole({ ...args, role: "moderator" }), "Couldn't Change Role");
                break;
            case "demote":
                run(setMemberRole({ ...args, role: "member" }), "Couldn't Change Role");
                break;
            case "remove":
                Alert.alert(
                    `Remove ${name}?`,
                    `${name} will lose access to "${album.title}". Photos and comments they've added will stay.`,
                    [
                        { text: "Cancel", style: "cancel" },
                        { text: "Remove", style: "destructive", onPress: () => run(removeMember(args), "Couldn't Remove Member") },
                    ],
                );
                break;
        }
    };

    const renderRow = (entry: RosterEntry, index: number) => (
        <Fragment key={entry.profileId}>
            {index > 0 ? <View style={[styles.divider, { backgroundColor: colors.border }]} /> : null}
            <MemberRow
            entry={entry}
            isSelf={entry.profileId === me?._id}
            actions={memberActions(role, entry, entry.profileId === me?._id, readOnly)}
            onAction={(action) => onAction(entry, action)}
            />
        </Fragment>
    );

    return (
        <>
            {closeButton}
            <ScrollView
                style={{ flex: 1, backgroundColor: colors.background }}
                contentContainerStyle={styles.content}
                contentInsetAdjustmentBehavior="automatic"
            >
                {requests.length > 0 ? (
                    <Section title={`Requests · ${requests.length}`} footer="They'll join once approved.">
                        {requests.map(renderRow)}
                    </Section>
                ) : null}

                <Section
                    title={`${members.length} ${members.length === 1 ? "Member" : "Members"}`}
                    footer={
                        role === "host"
                            ? "Tap someone to change their role or remove them. Moderators can edit the album, approve requests, and remove members."
                            : "Tap a member to remove them. Only the host can change roles or remove moderators."
                    }
                >
                    {members.map(renderRow)}
                </Section>
            </ScrollView>
        </>
    );
}

function Section({ title, footer, children }: { title: string; footer?: string; children: ReactNode }) {
    const { colors } = useAppTheme();
    return (
        <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.caption }]}>{title.toUpperCase()}</Text>
            <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>{children}</View>
            {footer ? <Text style={[styles.footer, { color: colors.caption }]}>{footer}</Text> : null}
        </View>
    );
}

// Icon names, not sources: Android toolbar icons render at startup, after this module loads.
const ACTION_MENU: Record<MemberAction, Omit<MenuAction, "id" | "image"> & { icon: PlatformIconName }> = {
    approve: { title: "Approve", icon: "checkmark" },
    decline: { title: "Decline", icon: "close", attributes: { destructive: true } },
    promote: { title: "Make Moderator", icon: "shield" },
    demote: { title: "Make Member", icon: "profile" },
    remove: { title: "Remove from Album", icon: "personRemove", attributes: { destructive: true } },
};

function MemberRow({
    entry,
    isSelf,
    actions,
    onAction,
}: {
    entry: RosterEntry;
    isSelf: boolean;
    actions: MemberAction[];
    onAction: (action: MemberAction) => void;
}) {
    const { colors } = useAppTheme();
    const name = displayName(entry);
    const subtitle = entry.status === "pending" ? "Wants to join" : ROLE_LABEL[entry.role];

    const row = (
        <View style={styles.row} testID={`member-${entry.profileId}`}>
            {/* Avatar is itself touchable; keep presses on the row. */}
            <View pointerEvents="none">
                <Avatar nickname={name} avatarKey={entry.avatarKey} ssoAvatarUrl={entry.ssoAvatarUrl} size={AVATAR_SIZE} />
            </View>
            <View style={styles.rowText}>
                <Text numberOfLines={1} style={[styles.name, { color: colors.text }]}>
                    {name}
                    {isSelf ? <Text style={{ color: colors.caption, fontWeight: "400" }}> (You)</Text> : null}
                </Text>
                <Text numberOfLines={1} style={[styles.subtitle, { color: colors.caption }]}>
                    {subtitle}
                </Text>
            </View>
            {actions.length > 0 ? <PlatformIcon name="more" size={18} color={colors.caption} /> : null}
        </View>
    );

    if (actions.length === 0) return row;

    // Tapping the row opens a native menu with the viewer's actions for this person.
    return (
        <MenuView
            title={name}
            actions={actions.map((action) => {
                const { icon, ...item } = ACTION_MENU[action];
                return { id: action, ...item, image: toolbarIcon(icon) };
            })}
            onPressAction={({ nativeEvent }) => onAction(nativeEvent.event as MemberAction)}
        >
            {row}
        </MenuView>
    );
}

const styles = StyleSheet.create({
    center: {
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
    },
    content: {
        padding: 16,
        gap: 24,
    },
    section: {
        gap: 6,
    },
    sectionTitle: {
        fontSize: 13,
        fontWeight: "500",
        paddingHorizontal: 16,
    },
    card: {
        borderRadius: 18,
        borderCurve: "continuous",
        borderWidth: StyleSheet.hairlineWidth,
        overflow: "hidden",
    },
    footer: {
        fontSize: 13,
        lineHeight: 18,
        paddingHorizontal: 16,
    },
    row: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingHorizontal: 16,
        paddingVertical: 10,
    },
    rowText: {
        flex: 1,
        gap: 1,
    },
    name: {
        fontSize: 16,
        fontWeight: "600",
    },
    subtitle: {
        fontSize: 13,
    },
    divider: {
        height: StyleSheet.hairlineWidth,
        marginLeft: 16 + AVATAR_SIZE + 12,
    },
});

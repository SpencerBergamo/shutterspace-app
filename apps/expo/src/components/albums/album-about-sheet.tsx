import Avatar from "@/src/components/Avatar";
import PlatformIcon from "@/src/components/PlatformIcon/platform-icon";
import type { PlatformIconName } from "@/src/components/PlatformIcon/platform-icon.types";
import {
    opaqueSheetModifiers,
    SHEET_CARD_PADDING,
    SHEET_CARD_RADIUS,
    SHEET_GAP,
    SHEET_INSET,
    SheetBackButton,
    SheetCard,
    sheetCardStyle,
    sheetCorner,
    SheetHeader,
    useSheetWidth,
} from "@/src/components/sheets";
import { SheetPages } from "@/src/components/sheets/sheet-pages";
import { ShareCodePanel } from "@/src/components/sheets/share-code-panel";
import { useAppTheme } from "@/src/context/AppThemeContext";
import useAlbumCover from "@/src/hooks/media/use-album-cover";
import { useAlbumInviteCode } from "@/src/hooks/use-album-invite-code";
import { formatDeletionDate, isAlbumPendingDeletion } from "@/src/lib/albumDeletion";
import { isAlbumReadOnly } from "@/src/lib/albumSort";
import { albumInviteUrl } from "@/src/lib/inviteCode";
import { BottomSheet, RNHostView } from "@expo/ui";
import { api } from "@shutterspace/backend/convex/_generated/api";
import type { Album, MemberRole } from "@shutterspace/backend/types/Album";
import { useQuery } from "convex/react";
import { Image } from "expo-image";
import { Fragment, useState } from "react";
import { Pressable, Text as RNText, StyleSheet, View } from "react-native";

/** One row in the sheet's action groups. The screen decides which ones the viewer gets. */
export interface AlbumSheetAction {
    key: string;
    title: string;
    icon: PlatformIconName;
    destructive?: boolean;
    onPress: () => void;
}

interface AlbumAboutSheetProps {
    album: Album;
    /** The viewer's role, for the "You" tag in the summary. */
    role: MemberRole | undefined;
    isPresented: boolean;
    onDismiss: () => void;
    /** Each inner array is its own card, e.g. [[Manage Members, Edit], [Delete]]. Empty groups are skipped. */
    actionGroups: AlbumSheetAction[][];
    /** Whether the viewer may invite people (ADR-0003); adds "Add Members", which slides to the invite QR code. */
    canInvite: boolean;
}

const AVATAR_SIZE = 36;
const ACTION_ICON_WIDTH = 24;
const ACTION_SPACING = 14;
/** Leading inset of an action row's divider: row padding + icon column + spacing. */
const ACTION_INSET = SHEET_CARD_PADDING + ACTION_ICON_WIDTH + ACTION_SPACING;
/** The invite QR code and its share tiles; the same size as the friend code sheet's. */
const INVITE_QR_WIDTH = 260;
/** Cover proportions: 16:9 on phones; wider on tablets so the sheet fits a landscape screen. */
const PHONE_COVER_ASPECT = 16 / 9;
const TABLET_COVER_ASPECT = 2;

/**
 * The album's info sheet, from the header's ⓘ: a native bottom sheet sized to
 * its content (a centered card on iPad, Material's max-width sheet on Android tablets). Cover, a compact summary (title, host, members, created), the
 * event when there is one, then the viewer's album actions.
 */
export function AlbumAboutSheet({ album, role, isPresented, onDismiss, actionGroups, canInvite }: AlbumAboutSheetProps) {
    const { colors } = useAppTheme();
    const { contentWidth, isTablet, sizingModifiers } = useSheetWidth();
    const [sharing, setSharing] = useState(false);

    // Only subscribe while the sheet is up.
    const host = useQuery(api.profile.getPublicProfileById, isPresented ? { profileId: album.hostId } : "skip");
    const memberships = useQuery(api.albumMembers.getMemberships, isPresented ? { albumId: album._id } : "skip");
    // Loaded with the sheet, so the share page has its code ready when it slides in.
    const inviteCode = useAlbumInviteCode(album._id, isPresented && canInvite);

    // Each time the sheet opens, it starts on the main page.
    const dismiss = () => {
        setSharing(false);
        onDismiss();
    };

    // Roster = the Host (not an albumMembers row, ADR-0001) + active members.
    const memberCount = memberships
        ? 1 + memberships.filter((m) => m.status !== "pending" && m.role !== "pending").length
        : undefined;
    const eventDates = formatEventDates(album);
    const locationName = album.location?.name;
    const groups = withAddMembersAction(actionGroups, canInvite, () => setSharing(true));

    return (
        <BottomSheet
            isPresented={isPresented}
            onDismiss={dismiss}
            testID="album-about-sheet"
            modifiers={[...opaqueSheetModifiers(colors.background), ...sizingModifiers]}
        >
            {/* One React Native host, so the two pages can slide as a whole. */}
            <RNHostView matchContents>
                <View style={{ paddingBottom: SHEET_INSET }}>
                    <SheetPages
                        width={contentWidth}
                        showDetail={sharing}
                        main={
                            <View style={styles.page}>
                                <CoverHero
                                    album={album}
                                    width={contentWidth}
                                    aspectRatio={isTablet ? TABLET_COVER_ASPECT : PHONE_COVER_ASPECT}
                                    status={statusLabel(album)}
                                />
                                <SummaryCard
                                    width={contentWidth}
                                    title={album.title}
                                    description={album.description}
                                    hostName={host?.nickname}
                                    hostAvatarKey={host?.avatarKey}
                                    hostSsoAvatarUrl={host?.ssoAvatarUrl}
                                    viewerIsHost={role === "host"}
                                    memberCount={memberCount}
                                    created={album._creationTime}
                                />
                                {eventDates || locationName ? (
                                    <SheetCard style={styles.details}>
                                        {eventDates ? <DetailLine icon="calendar" text={eventDates} /> : null}
                                        {locationName ? <DetailLine icon="location" text={locationName} /> : null}
                                    </SheetCard>
                                ) : null}
                                {groups.map((group) => (
                                    <SheetCard key={group[0].key} padding={0}>
                                        {group.map((action, index) => (
                                            <Fragment key={action.key}>
                                                {index > 0 ? (
                                                    <View style={[styles.rowDivider, { backgroundColor: colors.border }]} />
                                                ) : null}
                                                <ActionRow action={action} />
                                            </Fragment>
                                        ))}
                                    </SheetCard>
                                ))}
                            </View>
                        }
                        detail={
                            canInvite ? (
                                <AddMembersPage
                                    url={inviteCode ? albumInviteUrl(inviteCode) : undefined}
                                    albumTitle={album.title}
                                    onBack={() => setSharing(false)}
                                />
                            ) : null
                        }
                    />
                </View>
            </RNHostView>
        </BottomSheet>
    );
}

/**
 * Puts "Add Members" (which slides to the invite QR page) at the top of the
 * first group, above Manage Members and Edit Album. Only for viewers who may
 * invite; when they have no other non-destructive actions it gets its own card.
 */
function withAddMembersAction(groups: AlbumSheetAction[][], canInvite: boolean, openAddMembers: () => void) {
    const add: AlbumSheetAction = { key: "add-members", title: "Add Members", icon: "qrcode", onPress: openAddMembers };
    const nonEmpty = groups.filter((group) => group.length > 0);
    if (!canInvite) return nonEmpty;
    const first = groups[0] ?? [];
    if (first.length === 0) return [[add], ...nonEmpty];
    return nonEmpty.map((group) => (group === first ? [add, ...group] : group));
}

/** The album's invite link as a QR code, with share options, so people can be added in person or by link. */
function AddMembersPage({ url, albumTitle, onBack }: { url: string | undefined; albumTitle: string; onBack: () => void }) {
    const { colors } = useAppTheme();
    return (
        <View style={styles.sharePage}>
            <SheetHeader title="Add Members" leading={<SheetBackButton onPress={onBack} />} />
            <View style={styles.shareBody}>
                <ShareCodePanel
                    url={url}
                    width={INVITE_QR_WIDTH}
                    shareMessage={`Join "${albumTitle}" on Shutterspace`}
                    fileName="shutterspace-album-invite"
                    qrLabel={`Invite QR code for ${albumTitle}`}
                    testIDPrefix="album-invite"
                />
                <RNText style={[styles.shareCaption, { color: colors.caption }]}>
                    Anyone with this code can join the album.
                </RNText>
            </View>
        </View>
    );
}

/** The album cover, rounded, with a status pill when it's archived or being deleted. */
function CoverHero({
    album,
    width,
    aspectRatio,
    status,
}: {
    album: Album;
    width: number;
    aspectRatio: number;
    status: string | null;
}) {
    const { colors } = useAppTheme();
    const { coverUrl, cacheKey } = useAlbumCover(album._id, {
        cover: album.cover,
        publicCoverKey: album.publicCoverKey,
    });
    const deleting = isAlbumPendingDeletion(album);

    return (
        <View style={[styles.hero, { width, height: Math.round(width / aspectRatio), backgroundColor: colors.placeholder }]}>
            {coverUrl && cacheKey ? (
                <Image
                    source={{ uri: coverUrl, cacheKey }}
                    style={StyleSheet.absoluteFill}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                    transition={150}
                />
            ) : (
                <PlatformIcon name="gallery" size={40} color={colors.caption} />
            )}
            {status ? (
                <View style={[styles.statusPill, { backgroundColor: deleting ? colors.danger : "rgba(0,0,0,0.6)" }]}>
                    <PlatformIcon name={deleting ? "delete" : "archive"} size={14} color="white" />
                    <RNText style={styles.statusText}>{status}</RNText>
                </View>
            ) : null}
        </View>
    );
}

/**
 * Title (and description) over one line about the host: avatar, "Hosted by
 * Ryan", then members and created date. Compact so the actions fit below.
 */
function SummaryCard({
    width,
    title,
    description,
    hostName,
    hostAvatarKey,
    hostSsoAvatarUrl,
    viewerIsHost,
    memberCount,
    created,
}: {
    width: number;
    title: string;
    description?: string;
    hostName?: string;
    hostAvatarKey?: string;
    hostSsoAvatarUrl?: string;
    viewerIsHost: boolean;
    memberCount?: number;
    created: number;
}) {
    const { colors } = useAppTheme();
    const members =
        memberCount === undefined ? null : `${memberCount} ${memberCount === 1 ? "member" : "members"}`;
    const meta = [members, `Created ${formatShortDate(created)}`].filter(Boolean).join("  ·  ");

    return (
        <View style={[sheetCardStyle(colors), styles.summary, { width }]}>
            <RNText numberOfLines={2} style={[styles.title, { color: colors.text }]}>
                {title}
            </RNText>
            {description ? (
                <RNText numberOfLines={3} style={[styles.description, { color: colors.caption }]}>
                    {description}
                </RNText>
            ) : null}

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            <View style={styles.hostRow}>
                <View pointerEvents="none">
                    <Avatar
                        nickname={hostName ?? "Host"}
                        avatarKey={hostAvatarKey}
                        ssoAvatarUrl={hostSsoAvatarUrl}
                        size={AVATAR_SIZE}
                    />
                </View>
                <View style={styles.hostText}>
                    <RNText numberOfLines={1} style={[styles.hostName, { color: colors.text }]}>
                        {hostName ? `Hosted by ${viewerIsHost ? "you" : hostName}` : " "}
                    </RNText>
                    <RNText numberOfLines={1} style={[styles.meta, { color: colors.caption }]}>
                        {meta}
                    </RNText>
                </View>
            </View>
        </View>
    );
}

function ActionRow({ action }: { action: AlbumSheetAction }) {
    const { colors } = useAppTheme();
    const tint = action.destructive ? colors.danger : colors.primary;

    return (
        <Pressable
            accessibilityRole="button"
            accessibilityLabel={action.title}
            onPress={action.onPress}
            style={({ pressed }) => [styles.actionRow, pressed && { backgroundColor: colors.grey3 }]}
        >
            <View style={styles.actionIcon}>
                <PlatformIcon name={action.icon} size={19} color={tint} />
            </View>
            <RNText style={[styles.actionTitle, { color: action.destructive ? colors.danger : colors.text }]}>
                {action.title}
            </RNText>
        </Pressable>
    );
}

function DetailLine({ icon, text }: { icon: PlatformIconName; text: string }) {
    const { colors } = useAppTheme();

    return (
        <View style={styles.detailLine}>
            <PlatformIcon name={icon} size={18} color={colors.primary} />
            <RNText numberOfLines={2} style={[styles.detailText, { color: colors.text }]}>
                {text}
            </RNText>
        </View>
    );
}

function statusLabel(album: Album): string | null {
    if (isAlbumPendingDeletion(album)) {
        const date = formatDeletionDate(album);
        return date ? `Deletes ${date}` : "Deleting";
    }
    if (isAlbumReadOnly(album)) return "Archived";
    return null;
}

/** "Mar 4" this year, "Mar 4, 2025" otherwise. */
function formatShortDate(timestamp: number): string {
    const date = new Date(timestamp);
    const thisYear = date.getFullYear() === new Date().getFullYear();
    return date.toLocaleDateString(undefined, thisYear ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "numeric" });
}

/** The event's dates in venue-local time (ADR-0002), e.g. "June 7, 2026 – June 9, 2026". */
function formatEventDates(album: Album): string | null {
    const range = album.dateRange;
    if (!range) return null;

    // Legacy ISO-string ranges have no timezone; show them in the device's.
    const timeZone = "timezone" in range ? range.timezone : undefined;
    const start = new Date(range.start);
    if (Number.isNaN(start.getTime())) return null;
    const end = range.end !== undefined ? new Date(range.end) : undefined;

    const format = new Intl.DateTimeFormat(undefined, { month: "long", day: "numeric", year: "numeric", timeZone });
    const startLabel = format.format(start);
    if (!end || Number.isNaN(end.getTime())) return startLabel;
    // Not `formatRange`: Hermes doesn't implement it everywhere.
    const endLabel = format.format(end);
    return endLabel === startLabel ? startLabel : `${startLabel} – ${endLabel}`;
}

const styles = StyleSheet.create({
    hero: {
        ...sheetCorner(SHEET_CARD_RADIUS),
        overflow: "hidden",
        justifyContent: "center",
        alignItems: "center",
    },
    summary: {
        padding: SHEET_CARD_PADDING,
        gap: 4,
    },
    page: {
        gap: SHEET_GAP,
    },
    details: {
        gap: 12,
    },
    detailLine: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
    },
    detailText: {
        flex: 1,
        fontSize: 15,
    },
    actionRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: ACTION_SPACING,
        paddingHorizontal: SHEET_CARD_PADDING,
        paddingVertical: 14,
    },
    actionIcon: {
        width: ACTION_ICON_WIDTH,
        alignItems: "center",
    },
    actionTitle: {
        fontSize: 16,
    },
    rowDivider: {
        height: StyleSheet.hairlineWidth,
        marginLeft: ACTION_INSET,
    },
    sharePage: {
        flex: 1,
        gap: SHEET_GAP,
    },
    /** Centres the code in the space under the header. */
    shareBody: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        gap: SHEET_GAP,
    },
    shareCaption: {
        fontSize: 13,
        textAlign: "center",
    },
    title: {
        fontSize: 22,
        fontWeight: "800",
    },
    description: {
        fontSize: 14,
        lineHeight: 19,
    },
    divider: {
        height: StyleSheet.hairlineWidth,
        marginVertical: 10,
    },
    hostRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
    },
    hostText: {
        flex: 1,
        gap: 1,
    },
    hostName: {
        fontSize: 15,
        fontWeight: "600",
    },
    meta: {
        fontSize: 13,
    },
    statusPill: {
        position: "absolute",
        top: 12,
        left: 12,
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 14,
    },
    statusText: {
        color: "white",
        fontSize: 13,
        fontWeight: "600",
    },
});

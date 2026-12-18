import Avatar from "@/src/components/Avatar";
import PlatformIcon from "@/src/components/PlatformIcon/platform-icon";
import type { PlatformIconName } from "@/src/components/PlatformIcon/platform-icon.types";
import { toolbarIcon } from "@/src/components/PlatformIcon/toolbar-icon";
import { useAppTheme } from "@/src/context/AppThemeContext";
import useAlbumCover from "@/src/hooks/media/use-album-cover";
import { formatDeletionDate, isAlbumPendingDeletion } from "@/src/lib/albumDeletion";
import { isAlbumReadOnly } from "@/src/lib/albumSort";
import { BottomSheet, Button, Column, Icon, RNHostView, Row, Spacer, Text } from "@expo/ui";
import { api } from "@shutterspace/backend/convex/_generated/api";
import type { Album, MemberRole } from "@shutterspace/backend/types/Album";
import { useQuery } from "convex/react";
import { Image } from "expo-image";
import { Fragment } from "react";
// RN content inside RNHostViews (cover, summary) uses RN's Text.
import { Platform, Text as RNText, StyleSheet, useWindowDimensions, View } from "react-native";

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
    /** Each inner array is its own card, e.g. [[Invite, Edit], [Delete]]. Empty groups are skipped. */
    actionGroups: AlbumSheetAction[][];
}

/** The sheet's content inset (BottomSheet pads 16 on each side). */
const SHEET_PADDING = 16;
const CARD_RADIUS = 18;
const AVATAR_SIZE = 36;
/** Leading inset of an action row's divider: row padding + icon column + spacing. */
const ACTION_INSET = 16 + 24 + 14;
/**
 * iOS 26's floating sheet has ~42pt corners and the cover sits 16pt in, so a
 * 26pt continuous curve keeps the two concentric. Android sheets have small
 * top corners, so the cover matches the cards there.
 */
const COVER_RADIUS = Platform.OS === "ios" ? 42 - SHEET_PADDING : CARD_RADIUS;
/**
 * The sheet keeps iOS 26's Liquid Glass background, so cards sit on it as
 * mostly-opaque surface with a hairline border: readable over any photo behind.
 */
const CARD_OPACITY = 0.82;

/** `#RRGGBB` + an alpha byte. */
function withOpacity(hex: string, opacity: number) {
    const alpha = Math.round(Math.min(1, Math.max(0, opacity)) * 255).toString(16).padStart(2, "0");
    return `${hex.slice(0, 7)}${alpha}`;
}

/**
 * The album's info sheet, from the header's ⓘ: a native bottom sheet sized to
 * its content. Cover, a compact summary (title, host, members, created), the
 * event when there is one, then the viewer's album actions.
 */
export function AlbumAboutSheet({ album, role, isPresented, onDismiss, actionGroups }: AlbumAboutSheetProps) {
    const { colors } = useAppTheme();
    const { width } = useWindowDimensions();

    // Only subscribe while the sheet is up.
    const host = useQuery(api.profile.getPublicProfileById, isPresented ? { profileId: album.hostId } : "skip");
    const memberships = useQuery(api.albumMembers.getMemberships, isPresented ? { albumId: album._id } : "skip");

    const contentWidth = width - SHEET_PADDING * 2;
    const card = withOpacity(colors.surface, CARD_OPACITY);
    const cardStyle = { backgroundColor: card, borderRadius: CARD_RADIUS, borderWidth: 0.5, borderColor: colors.border };

    // Roster = the Host (not an albumMembers row, ADR-0001) + active members.
    const memberCount = memberships
        ? 1 + memberships.filter((m) => m.status !== "pending" && m.role !== "pending").length
        : undefined;
    const eventDates = formatEventDates(album);
    const locationName = album.location?.name;
    const groups = actionGroups.filter((group) => group.length > 0);

    return (
        <BottomSheet isPresented={isPresented} onDismiss={onDismiss} testID="album-about-sheet">
            <Column spacing={14} style={{ paddingBottom: SHEET_PADDING }}>
                <RNHostView matchContents>
                    <CoverHero album={album} width={contentWidth} status={statusLabel(album)} />
                </RNHostView>

                {/* Plain RN in one host view: an avatar host inside a native Row grows to fill it. */}
                <RNHostView matchContents>
                    <SummaryCard
                        width={contentWidth}
                        background={card}
                        title={album.title}
                        description={album.description}
                        hostName={host?.nickname}
                        hostAvatarKey={host?.avatarKey}
                        hostSsoAvatarUrl={host?.ssoAvatarUrl}
                        viewerIsHost={role === "host"}
                        memberCount={memberCount}
                        created={album._creationTime}
                    />
                </RNHostView>

                {eventDates || locationName ? (
                    <Column spacing={12} style={{ width: contentWidth, padding: 16, ...cardStyle }}>
                        {eventDates ? <DetailLine icon="calendar" text={eventDates} /> : null}
                        {locationName ? <DetailLine icon="location" text={locationName} /> : null}
                    </Column>
                ) : null}

                {groups.map((group) => (
                    <Column key={group[0].key} style={{ width: contentWidth, ...cardStyle }}>
                        {group.map((action, index) => (
                            <Fragment key={action.key}>
                                {index > 0 ? (
                                    <Row style={{ paddingLeft: ACTION_INSET }}>
                                        <Column
                                            style={{
                                                width: contentWidth - ACTION_INSET,
                                                height: 0.5,
                                                backgroundColor: colors.border,
                                            }}
                                        />
                                    </Row>
                                ) : null}
                                <ActionRow action={action} width={contentWidth} />
                            </Fragment>
                        ))}
                    </Column>
                ))}
            </Column>
        </BottomSheet>
    );
}

/** The album cover, 16:9 and rounded, with a status pill when it's archived or being deleted. */
function CoverHero({ album, width, status }: { album: Album; width: number; status: string | null }) {
    const { colors } = useAppTheme();
    const { coverUrl, cacheKey } = useAlbumCover(album._id, {
        cover: album.cover,
        publicCoverKey: album.publicCoverKey,
    });
    const deleting = isAlbumPendingDeletion(album);

    return (
        <View style={[styles.hero, { width, height: Math.round((width * 9) / 16), backgroundColor: colors.placeholder }]}>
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
    background,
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
    background: string;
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
        <View style={[styles.summary, { width, backgroundColor: background, borderColor: colors.border }]}>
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

function ActionRow({ action, width }: { action: AlbumSheetAction; width: number }) {
    const { colors } = useAppTheme();
    const tint = action.destructive ? colors.danger : colors.primary;

    return (
        <Button variant="text" onPress={action.onPress}>
            <Row alignment="center" spacing={14} style={{ width, paddingHorizontal: 16, paddingVertical: 14 }}>
                <Column alignment="center" style={{ width: 24 }}>
                    <Icon name={toolbarIcon(action.icon)} size={19} color={tint} />
                </Column>
                <Text textStyle={{ fontSize: 16, color: action.destructive ? colors.danger : colors.text }}>
                    {action.title}
                </Text>
                <Spacer />
            </Row>
        </Button>
    );
}

function DetailLine({ icon, text }: { icon: PlatformIconName; text: string }) {
    const { colors } = useAppTheme();

    return (
        <Row alignment="center" spacing={12}>
            <Icon name={toolbarIcon(icon)} size={18} color={colors.primary} />
            <Text numberOfLines={2} textStyle={{ fontSize: 15, color: colors.text }}>
                {text}
            </Text>
        </Row>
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
        borderRadius: COVER_RADIUS,
        borderCurve: "continuous",
        overflow: "hidden",
        justifyContent: "center",
        alignItems: "center",
    },
    summary: {
        padding: 16,
        gap: 4,
        borderRadius: CARD_RADIUS,
        borderCurve: "continuous",
        borderWidth: StyleSheet.hairlineWidth,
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

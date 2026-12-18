import PlatformIcon from "@/src/components/PlatformIcon/platform-icon";
import InboxRow from "@/src/components/inbox/inbox-row";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { api } from "@shutterspace/backend/convex/_generated/api";
import type { InboxNotification } from "@shutterspace/backend/types/Notification";
import { useMutation, usePaginatedQuery, useQuery } from "convex/react";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, SectionList, StyleSheet, Text, View } from "react-native";

const PAGE_SIZE = 30;

interface InboxSection {
    title: string | null;
    data: InboxNotification[];
}

/**
 * Activity from the caller's albums: comments, reactions, new photos, joins and
 * album lifecycle. Opening it marks everything seen (clearing the home badge),
 * while what was new on arrival stays marked until the screen closes.
 */
export default function InboxScreen() {
    const { colors } = useAppTheme();
    const summary = useQuery(api.notifications.inboxSummary);
    const markInboxSeen = useMutation(api.notifications.markInboxSeen);
    const { results, status, loadMore } = usePaginatedQuery(
        api.notifications.listInbox,
        {},
        { initialNumItems: PAGE_SIZE },
    );

    // Captured once: marking the inbox seen moves `seenAt` forward right away.
    const [openedSeenAt, setOpenedSeenAt] = useState<number | null>(null);
    if (openedSeenAt === null && summary) setOpenedSeenAt(summary.seenAt);

    const ready = openedSeenAt !== null;
    useEffect(() => {
        if (!ready) return;
        const mark = () => markInboxSeen().catch((error: unknown) => console.error("Couldn't mark inbox seen:", error));
        void mark();
        // Again on the way out, so anything that arrived while it was open doesn't badge.
        return () => void mark();
    }, [ready, markInboxSeen]);

    const sections = useMemo<InboxSection[]>(() => {
        const since = openedSeenAt ?? Infinity;
        const fresh = results.filter((n) => n.updatedAt > since);
        const earlier = results.filter((n) => n.updatedAt <= since);
        if (fresh.length === 0) return earlier.length ? [{ title: null, data: earlier }] : [];
        return [
            { title: "New", data: fresh },
            ...(earlier.length ? [{ title: "Earlier", data: earlier }] : []),
        ];
    }, [results, openedSeenAt]);

    const loading = status === "LoadingFirstPage" || !ready;
    const empty = loading || sections.length === 0;

    return (
        <>
            <SectionList
                testID="inbox-list"
                contentInsetAdjustmentBehavior="automatic"
                style={{ flex: 1, backgroundColor: colors.background }}
                contentContainerStyle={{ paddingBottom: 32 }}
                // Nothing to scroll: the placeholder below stays put instead of bouncing.
                scrollEnabled={!empty}
                sections={loading ? [] : sections}
                keyExtractor={(n) => n._id}
                stickySectionHeadersEnabled={false}
                renderItem={({ item }) => (
                    <InboxRow notification={item} unread={openedSeenAt !== null && item.updatedAt > openedSeenAt} />
                )}
                renderSectionHeader={({ section }) =>
                    section.title ? (
                        <Text
                            accessibilityRole="header"
                            style={{
                                fontSize: 20,
                                fontWeight: "700",
                                color: colors.text,
                                paddingHorizontal: 16,
                                paddingTop: 20,
                                paddingBottom: 4,
                            }}
                        >
                            {section.title}
                        </Text>
                    ) : null
                }
                onEndReached={() => {
                    if (status === "CanLoadMore") loadMore(PAGE_SIZE);
                }}
                onEndReachedThreshold={0.5}
                ListFooterComponent={
                    status === "LoadingMore" ? <ActivityIndicator style={{ paddingVertical: 16 }} /> : null
                }
            />
            {/*
              Over the whole screen rather than inside the list, so it's centered on what the
              user sees: in the list it would sit below the header's inset and overflow it.
            */}
            {empty ? (
                <View
                    pointerEvents="box-none"
                    style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center" }]}
                >
                    {loading ? <InboxLoading /> : <InboxEmpty />}
                </View>
            ) : null}
        </>
    );
}

function InboxLoading() {
    const { colors } = useAppTheme();
    return (
        <View>
            <ActivityIndicator accessibilityLabel="Loading notifications" color={colors.caption} />
        </View>
    );
}

function InboxEmpty() {
    const { colors } = useAppTheme();
    return (
        <View
            testID="inbox-empty"
            style={{ alignItems: "center", gap: 8, paddingHorizontal: 40 }}
        >
            <PlatformIcon name="inbox" size={44} color={colors.caption} />
            <Text style={{ fontSize: 20, fontWeight: "600", color: colors.text, marginTop: 4 }}>No Notifications Yet</Text>
            <Text style={{ fontSize: 15, color: colors.caption, textAlign: "center" }}>
                Comments, reactions and new photos in your albums will show up here.
            </Text>
        </View>
    );
}

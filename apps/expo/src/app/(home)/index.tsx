import { AlbumsEmptyState, AlbumsList } from "@/src/components/albums";
import { AlbumSectionHeading } from "@/src/components/home/album-section-heading";
import { FeaturedAlbumCard } from "@/src/components/home/featured-album-card";
import { HomeBottomToolbar, HomeHeaderToolbar, useBottomToolbarClearance } from "@/src/components/home/home-toolbars";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { useAllUserAlbums } from "@/src/hooks/use-all-user-albums";
import { isAlbumPendingDeletion } from "@/src/lib/albumDeletion";
import { arrangeAlbums, sortAlbums } from "@/src/lib/albumSort";
import { useHomePreferences } from "@/src/store/useHomePreferences";
import { api } from "@shutterspace/backend/convex/_generated/api";
import { useQuery } from "convex/react";
import { router, Stack } from "expo-router";
import { useCallback, useDeferredValue, useMemo, useState } from "react";
import { Platform, StyleSheet, View } from "react-native";

/** Below this many albums a "Jump back in" card would mostly repeat the grid. */
const FEATURED_MIN_ALBUMS = 3;

export default function HomeScreen() {
    const { colors } = useAppTheme();
    const bottomClearance = useBottomToolbarClearance();

    const albums = useAllUserAlbums();
    const profile = useQuery(api.profile.getUserProfile);
    const unreadCount = useQuery(api.notifications.inboxSummary)?.unreadCount ?? 0;
    const friendRequestCount = useQuery(api.friendships.incomingRequestCount) ?? 0;
    const sortBy = useHomePreferences((state) => state.sortBy);
    const setSortBy = useHomePreferences((state) => state.setSortBy);
    const layout = useHomePreferences((state) => state.layout);
    const setLayout = useHomePreferences((state) => state.setLayout);

    const [searchActive, setSearchActive] = useState(false);
    const [query, setQuery] = useState("");
    const deferredQuery = useDeferredValue(query);
    const trimmedQuery = deferredQuery.trim();

    const isLoading = albums === undefined;
    const hasAlbums = !!albums && albums.length > 0;

    const displayAlbums = useMemo(
        () => (albums ? arrangeAlbums(albums, sortBy, deferredQuery) : []),
        [albums, sortBy, deferredQuery],
    );

    const featuredAlbum = useMemo(() => {
        if (searchActive || !albums || albums.length < FEATURED_MIN_ALBUMS) return undefined;
        // An album awaiting deletion isn't somewhere to jump back into.
        return sortAlbums(albums.filter((album) => !isAlbumPendingDeletion(album)), "updated")[0];
    }, [albums, searchActive]);

    const startSearch = useCallback(() => setSearchActive(true), []);
    const endSearch = useCallback(() => {
        setSearchActive(false);
        setQuery("");
    }, []);

    const openAdd = useCallback(() => router.push("/(home)/add"), []);
    const openCreate = useCallback(() => router.push("/(home)/new-album"), []);
    const openCamera = useCallback(() => router.push("/(home)/camera"), []);

    const listHeader = useMemo(
        () => (
            <View>
                {featuredAlbum ? <FeaturedAlbumCard album={featuredAlbum} /> : null}
                {hasAlbums ? (
                    <AlbumSectionHeading
                        title={trimmedQuery ? "Results" : "All albums"}
                        count={displayAlbums.length}
                    />
                ) : null}
            </View>
        ),
        [featuredAlbum, hasAlbums, trimmedQuery, displayAlbums.length],
    );

    const renderEmpty = useCallback(() => {
        if (isLoading) return <AlbumsSkeleton />;
        if (trimmedQuery) return <AlbumsEmptyState variant="search" query={trimmedQuery} />;
        return <AlbumsEmptyState onCreate={openCreate} onJoin={openAdd} />;
    }, [isLoading, trimmedQuery, openCreate, openAdd]);

    return (
        <>
            {/* First child, so the native header tracks its scroll and collapses the large title. */}
            <AlbumsList
                albums={displayAlbums}
                layout={layout}
                sortBy={sortBy}
                layoutKey={sortBy}
                ListHeaderComponent={listHeader}
                ListEmptyComponent={renderEmpty}
                bottomInset={bottomClearance}
                keyboardDismissMode="on-drag"
                style={{ backgroundColor: colors.background }}
            />

            <Stack.Screen
                options={{
                    // Android has no large title; an opaque bar keeps the list from sliding under it.
                    // headerTransparent: Platform.OS === "ios",
                    headerStyle: Platform.OS === "ios" ? undefined : { backgroundColor: colors.background },
                }}
            />
            <Stack.SearchBar
                placeholder="Search albums"
                autoCapitalize="none"
                tintColor={colors.primary}
                textColor={colors.text}
                hintTextColor={colors.caption}
                headerIconColor={colors.text}
                onChangeText={(event) => setQuery(event.nativeEvent.text)}
                onFocus={startSearch}
                onOpen={startSearch}
                onCancelButtonPress={endSearch}
                onClose={endSearch}
            />
            <HomeHeaderToolbar
                profile={profile}
                sortBy={sortBy}
                onSortChange={setSortBy}
                layout={layout}
                onLayoutChange={setLayout}
                unreadCount={unreadCount}
                friendRequestCount={friendRequestCount}
            />
            <HomeBottomToolbar onCreate={openCreate} onJoin={openAdd} onCamera={openCamera} />
        </>
    );
}

function AlbumsSkeleton() {
    const { colors } = useAppTheme();

    return (
        <View testID="albums-skeleton" style={styles.skeleton} accessibilityLabel="Loading albums">
            {Array.from({ length: 4 }, (_, index) => (
                <View key={index} style={styles.skeletonItem}>
                    <View style={[styles.skeletonCover, { backgroundColor: colors.grey2 }]} />
                    <View style={[styles.skeletonLine, { backgroundColor: colors.grey2 }]} />
                    <View style={[styles.skeletonLine, styles.skeletonLineShort, { backgroundColor: colors.grey2 }]} />
                </View>
            ))}
        </View>
    );
}

const styles = StyleSheet.create({
    skeleton: {
        flexDirection: "row",
        flexWrap: "wrap",
        justifyContent: "space-between",
        rowGap: 20,
        opacity: 0.7,
    },
    skeletonItem: {
        width: "48%",
        gap: 8,
    },
    skeletonCover: {
        width: "100%",
        aspectRatio: 1,
        borderRadius: 20,
        borderCurve: "continuous",
    },
    skeletonLine: {
        height: 14,
        width: "75%",
        borderRadius: 7,
    },
    skeletonLineShort: {
        width: "45%",
    },
});

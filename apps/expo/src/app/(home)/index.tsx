import { AlbumsEmptyState, AlbumsList } from "@/src/components/albums";
import { AlbumSortBar } from "@/src/components/home/album-sort-bar";
import { FeaturedAlbumCard } from "@/src/components/home/featured-album-card";
import { HomeHeader } from "@/src/components/home/home-header";
import { QuickActionDock, useDockClearance } from "@/src/components/home/quick-action-dock";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { useAllUserAlbums } from "@/src/hooks/use-all-user-albums";
import { arrangeAlbums, sortAlbums } from "@/src/lib/albumSort";
import { useHomePreferences } from "@/src/store/useHomePreferences";
import { api } from "@shutterspace/backend/convex/_generated/api";
import { useQuery } from "convex/react";
import { LinearGradient } from "expo-linear-gradient";
import { router, Stack, useFocusEffect } from "expo-router";
import { useCallback, useDeferredValue, useMemo, useState } from "react";
import { BackHandler, Keyboard, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** Below this many albums a "Jump back in" card would mostly repeat the grid. */
const FEATURED_MIN_ALBUMS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

export default function HomeScreen() {
    const { colors } = useAppTheme();
    const insets = useSafeAreaInsets();
    const dockClearance = useDockClearance();

    const albums = useAllUserAlbums();
    const profile = useQuery(api.profile.getUserProfile);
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
        return sortAlbums(albums, "updated")[0];
    }, [albums, searchActive]);

    // Captured once per mount: "today" doesn't need to tick while the screen is open.
    const [mountedAt] = useState(() => Date.now());
    const activeToday = useMemo(() => {
        if (!albums) return 0;
        const since = mountedAt - DAY_MS;
        return albums.filter((album) => album.updatedAt >= since).length;
    }, [albums, mountedAt]);

    const endSearch = useCallback(() => {
        Keyboard.dismiss();
        setSearchActive(false);
        setQuery("");
    }, []);

    // Android back closes search before leaving the screen.
    useFocusEffect(
        useCallback(() => {
            if (!searchActive) return;
            const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
                endSearch();
                return true;
            });
            return () => subscription.remove();
        }, [searchActive, endSearch]),
    );

    const openAdd = useCallback(() => router.push("/(home)/add"), []);
    const openCreate = useCallback(() => router.push("/(home)/new-album"), []);
    const openCamera = useCallback(() => router.push("/(home)/camera"), []);

    const listHeader = useMemo(
        () => (
            <View>
                <HomeHeader
                    profile={profile}
                    subtitle={
                        activeToday > 0
                            ? `${activeToday} ${activeToday === 1 ? "album" : "albums"} active today`
                            : undefined
                    }
                />
                {featuredAlbum ? <FeaturedAlbumCard album={featuredAlbum} /> : null}
                {hasAlbums ? (
                    <AlbumSortBar
                        title={trimmedQuery ? "Results" : "All albums"}
                        count={displayAlbums.length}
                        sortBy={sortBy}
                        onSortChange={setSortBy}
                        layout={layout}
                        onLayoutChange={setLayout}
                    />
                ) : null}
            </View>
        ),
        [profile, activeToday, featuredAlbum, hasAlbums, trimmedQuery, displayAlbums.length, sortBy, setSortBy, layout, setLayout],
    );

    const renderEmpty = useCallback(() => {
        if (isLoading) return <AlbumsSkeleton />;
        if (trimmedQuery) return <AlbumsEmptyState variant="search" query={trimmedQuery} />;
        return <AlbumsEmptyState onCreate={openCreate} onJoin={openAdd} />;
    }, [isLoading, trimmedQuery, openCreate, openAdd]);

    return (
        <View style={[styles.screen, { backgroundColor: colors.background }]}>
            <Stack.Screen options={{ headerShown: false }} />

            <AlbumsList
                albums={displayAlbums}
                layout={layout}
                sortBy={sortBy}
                layoutKey={sortBy}
                ListHeaderComponent={listHeader}
                ListEmptyComponent={renderEmpty}
                bottomInset={dockClearance}
                keyboardDismissMode="on-drag"
                topInset={insets.top}
            />

            {/* Fades content scrolling under the status bar. */}
            <LinearGradient
                pointerEvents="none"
                colors={[colors.background, colors.background + "00"]}
                style={[styles.topFade, { height: insets.top + 16 }]}
            />

            <QuickActionDock
                searchActive={searchActive}
                query={query}
                onQueryChange={setQuery}
                onSearchStart={() => setSearchActive(true)}
                onSearchEnd={endSearch}
                onCreate={openCreate}
                onJoin={openAdd}
                onCamera={openCamera}
            />
        </View>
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
    screen: {
        flex: 1,
    },
    topFade: {
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
    },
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

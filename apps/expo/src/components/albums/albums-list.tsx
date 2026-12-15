import { getAlbumGridItemSpacing, getAlbumGridMetrics, isWideLayout } from "@/src/lib/albumGridLayout";
import type { AlbumSortOption } from "@/src/lib/albumSort";
import type { AlbumLayout } from "@/src/store/useHomePreferences";
import { FlashList } from "@shopify/flash-list";
import { Album } from "@shutterspace/backend/types/Album";
import { useCallback, useEffect, useState, type ComponentProps, type ReactElement } from "react";
import { useWindowDimensions, View, type StyleProp, type ViewStyle } from "react-native";
import Animated from "react-native-reanimated";
import AlbumListCard from "./album-list-card";
import AlbumRow from "./album-row";
import { tileEntering } from "./tile-entering";

export {
    COLUMN_GAP,
    getAlbumGridItemSpacing,
    getAlbumGridMetrics,
    HORIZONTAL_PADDING,
} from "@/src/lib/albumGridLayout";

const ROW_GAP = 10;
/** Only the first screenful animates in; anything further down is offscreen anyway. */
const ANIMATED_ROWS = 6;
const TRANSITION_MS = 900;

type FlashListProps = ComponentProps<typeof FlashList<Album>>;

interface AlbumsListProps {
    albums: Album[] | undefined;
    onEndReached?: () => void;
    ListEmptyComponent?: () => ReactElement;
    ListHeaderComponent?: FlashListProps["ListHeaderComponent"];
    style?: StyleProp<ViewStyle>;
    /** Remount the list when this changes (e.g. sort) so FlashList recalculates column layout. */
    layoutKey?: string;
    layout?: AlbumLayout;
    sortBy?: AlbumSortOption;
    /** Extra space under the last album, e.g. to clear a floating toolbar. */
    bottomInset?: number;
    /**
     * Space above the first row for a screen without a native header. When set,
     * iOS stops adding safe-area insets itself so both platforms match.
     */
    topInset?: number;
    onScroll?: FlashListProps["onScroll"];
    keyboardDismissMode?: FlashListProps["keyboardDismissMode"];
}

/**
 * Albums as a responsive grid or list. Column count follows the window width
 * (2-up on phones, up to 6 on a large iPad; list rows flow into columns on
 * tablets) and updates on rotation. Switching layout, sort or column count
 * replays a short staggered entrance so tiles visibly regroup instead of
 * snapping.
 */
export function AlbumsList({
    albums,
    onEndReached,
    ListEmptyComponent,
    ListHeaderComponent,
    style,
    layoutKey,
    layout = "grid",
    sortBy,
    bottomInset = 32,
    topInset,
    onScroll,
    keyboardDismissMode,
}: AlbumsListProps) {
    const { width } = useWindowDimensions();
    const { columns, horizontalPadding, columnGap } = getAlbumGridMetrics(width, layout);
    const wide = isWideLayout(width);
    const isGrid = layout === "grid";

    // Animate only after an arrangement change, never on first load or while scrolling.
    const arrangementKey = `${layout}-${columns}-${layoutKey ?? ""}`;
    const [lastArrangement, setLastArrangement] = useState(arrangementKey);
    const [animating, setAnimating] = useState(false);
    if (arrangementKey !== lastArrangement) {
        setLastArrangement(arrangementKey);
        setAnimating(true);
    }
    useEffect(() => {
        if (!animating) return;
        const timer = setTimeout(() => setAnimating(false), TRANSITION_MS);
        return () => clearTimeout(timer);
    }, [animating, arrangementKey]);

    const renderItem = useCallback(
        ({ item, index }: { item: Album; index: number }) => {
            const href = `/(home)/album/${item._id}`;
            const row = Math.floor(index / columns);
            const column = index % columns;
            const entering = animating && row < ANIMATED_ROWS ? tileEntering(row + column, isGrid) : undefined;
            const spacing = getAlbumGridItemSpacing(index, columns, columnGap);

            return (
                <View
                    testID={isGrid ? "album-grid-item" : "album-list-item"}
                    style={{
                        flex: 1,
                        ...spacing,
                        paddingBottom: isGrid ? columnGap + 8 : ROW_GAP,
                    }}
                >
                    <Animated.View entering={entering}>
                        {isGrid ? (
                            <AlbumListCard album={item} href={href} sortBy={sortBy} large={wide} />
                        ) : (
                            <AlbumRow album={item} href={href} sortBy={sortBy} />
                        )}
                    </Animated.View>
                </View>
            );
        },
        [animating, columns, columnGap, isGrid, sortBy, wide],
    );

    return (
        <FlashList
            key={arrangementKey}
            style={{ flex: 1, ...(style as ViewStyle) }}
            data={albums}
            numColumns={columns}
            keyExtractor={(item) => item._id}
            contentInsetAdjustmentBehavior={topInset === undefined ? "automatic" : "never"}
            contentContainerStyle={{
                paddingHorizontal: horizontalPadding,
                paddingTop: topInset,
                paddingBottom: bottomInset,
                flexGrow: 1,
            }}
            renderItem={renderItem}
            ListHeaderComponent={ListHeaderComponent}
            ListEmptyComponent={ListEmptyComponent}
            onEndReached={onEndReached}
            onEndReachedThreshold={0.5}
            onScroll={onScroll}
            scrollEventThrottle={16}
            keyboardDismissMode={keyboardDismissMode}
            keyboardShouldPersistTaps="handled"
            extraData={`${arrangementKey}-${sortBy}-${animating}`}
        />
    );
}

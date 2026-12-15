import type { AlbumSortOption } from "@/src/lib/albumSort";
import type { AlbumLayout } from "@/src/store/useHomePreferences";
import { FlashList } from "@shopify/flash-list";
import { Album } from "@shutterspace/backend/types/Album";
import { useCallback, type ComponentProps, type ReactElement } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import AlbumListCard from "./album-list-card";
import AlbumRow from "./album-row";

export const HORIZONTAL_PADDING = 16;
export const COLUMN_GAP = 12;
export const NUM_COLUMNS = 2;
const ROW_GAP = 8;

/** Half the column gap applied as padding on each side of the inter-column gap. */
export function getAlbumGridItemSpacing(index: number) {
    const column = index % NUM_COLUMNS;
    const isFirstColumn = column === 0;
    const isLastColumn = column === NUM_COLUMNS - 1;

    return {
        paddingLeft: isFirstColumn ? 0 : COLUMN_GAP / 2,
        paddingRight: isLastColumn ? 0 : COLUMN_GAP / 2,
    };
}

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
    const isGrid = layout === "grid";

    const renderItem = useCallback(({ item, index }: { item: Album; index: number }) => {
        const href = `/(home)/album/${item._id}`;

        if (!isGrid) {
            return (
                <View style={{ paddingBottom: ROW_GAP }}>
                    <AlbumRow album={item} href={href} sortBy={sortBy} />
                </View>
            );
        }

        const { paddingLeft, paddingRight } = getAlbumGridItemSpacing(index);
        return (
            <View
                testID="album-grid-item"
                style={{
                    flex: 1,
                    paddingLeft,
                    paddingRight,
                    paddingBottom: COLUMN_GAP + 8,
                }}
            >
                <AlbumListCard album={item} href={href} sortBy={sortBy} />
            </View>
        );
    }, [isGrid, sortBy]);

    return (
        <FlashList
            key={`${layout}-${layoutKey ?? ""}`}
            style={{ flex: 1, ...(style as ViewStyle) }}
            data={albums}
            numColumns={isGrid ? NUM_COLUMNS : 1}
            keyExtractor={(item) => item._id}
            contentInsetAdjustmentBehavior={topInset === undefined ? "automatic" : "never"}
            contentContainerStyle={{
                paddingHorizontal: HORIZONTAL_PADDING,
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
            extraData={`${layoutKey}-${sortBy}`}
        />
    );
}

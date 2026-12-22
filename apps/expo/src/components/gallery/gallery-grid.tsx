import type { MediaListItem, MediaListStatus } from "@/src/hooks/media/use-infinite-media-list";
import { FlashList } from "@shopify/flash-list";
import { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import { useHeaderHeight } from "expo-router/react-navigation";
import { useCallback } from "react";
import {
    ActivityIndicator,
    Text,
    View,
    type NativeScrollEvent,
    type NativeSyntheticEvent,
    type StyleProp,
    type ViewStyle,
} from "react-native";
import {
    getGalleryGridItemSpacing,
    HORIZONTAL_PADDING,
    NUM_COLUMNS,
} from "./gallery-layout";
import { GalleryTile } from "./gallery-tile";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { GalleryUploadTile } from "./gallery-upload-tile";

interface GalleryGridProps {
    /** Uploads in flight and committed media, in display order (see useInfiniteMediaList). */
    items: MediaListItem[];
    albumId: Id<"albums">;
    onEndReached?: () => void;
    status: MediaListStatus;
    style?: StyleProp<ViewStyle>;
    onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
    /** Space under the last row, e.g. to scroll clear of a floating button. */
    bottomInset?: number;
    numColumns?: number;
    /** Shown when there's nothing to list (e.g. a filter with no matches). */
    emptyMessage?: string;
}


export function GalleryGrid({
    items,
    albumId,
    onEndReached,
    status,
    style,
    onScroll,
    bottomInset = 32,
    numColumns = NUM_COLUMNS,
    emptyMessage,
}: GalleryGridProps) {
    const { colors } = useAppTheme();
    const headerHeight = useHeaderHeight();
    const keyExtractor = useCallback((item: MediaListItem) => item.key, []);
    // Uploads and committed media are different components; recycle each only into its own kind.
    const getItemType = useCallback((item: MediaListItem) => item.kind, []);

    const renderItem = useCallback(({ item, index }: { item: MediaListItem; index: number }) => {
        const { paddingLeft, paddingRight } = getGalleryGridItemSpacing(index, numColumns);

        return (
            <View
                testID="gallery-grid-item"
                style={{
                    flex: 1,
                    paddingLeft,
                    paddingRight,
                }}
            >
                {item.kind === "upload" ? (
                    <GalleryUploadTile upload={item.upload} />
                ) : (
                    <GalleryTile media={item.media} albumId={albumId} />
                )}
            </View>
        );
    }, [albumId, numColumns]);

    // The header is transparent, so the first row starts below it (plus one row gap).
    const HeaderComponent = useCallback(() => (
        <View testID="gallery-grid-header-spacer" style={{ height: headerHeight + 2 }} />
    ), [headerHeight]);

    const EmptyComponent = useCallback(() => (
        <View style={{ flex: 1, alignItems: "center", paddingTop: 48, paddingHorizontal: 32 }}>
            {emptyMessage && status === "Exhausted" ? (
                <Text style={{ fontSize: 16, lineHeight: 22, color: colors.caption, textAlign: "center" }}>
                    {emptyMessage}
                </Text>
            ) : null}
        </View>
    ), [emptyMessage, status, colors.caption]);

    const FooterComponent = useCallback(() => {
        if (status === "LoadingMore") {
            return (
                <View style={{ justifyContent: "center", alignItems: "center", paddingVertical: 16 }}>
                    <ActivityIndicator />
                </View>
            );
        }
        return null;
    }, [status]);

    return (
        <View style={{ flex: 1 }}>
            <FlashList
                // FlashList can't change numColumns in place (e.g. resizing into Split View).
                key={numColumns}
                style={{ flex: 1, ...(style as ViewStyle) }}
                data={items}
                numColumns={numColumns}
                keyExtractor={keyExtractor}
                getItemType={getItemType}
                contentContainerStyle={{
                    paddingHorizontal: HORIZONTAL_PADDING,
                    paddingBottom: bottomInset,
                    flexGrow: 1,
                }}
                renderItem={renderItem}
                onEndReached={onEndReached}
                onEndReachedThreshold={0.5}
                onScroll={onScroll}
                scrollEventThrottle={16}
                ListEmptyComponent={EmptyComponent}
                ListHeaderComponent={HeaderComponent}
                ListFooterComponent={FooterComponent}
            />
        </View>
    );
}

import type { MediaListItem, MediaListStatus } from "@/src/hooks/media/use-infinite-media-list";
import { FlashList } from "@shopify/flash-list";
import { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import { AlbumCover } from "@shutterspace/backend/types/Album";
import { useHeaderHeight } from "expo-router/react-navigation";
import { useCallback } from "react";
import {
    ActivityIndicator,
    View,
    type NativeScrollEvent,
    type NativeSyntheticEvent,
    type StyleProp,
    type ViewStyle,
} from "react-native";
import { GalleryGridHeader } from "./gallery-grid-header";
import {
    getGalleryGridItemSpacing,
    HORIZONTAL_PADDING,
    NUM_COLUMNS,
} from "./gallery-layout";
import { GalleryTile } from "./gallery-tile";
import { GalleryUploadTile } from "./gallery-upload-tile";

interface GalleryGridProps {
    /** Uploads in flight and committed media, in display order (see useInfiniteMediaList). */
    items: MediaListItem[];
    albumId: Id<"albums">;
    cover?: AlbumCover;
    publicCoverKey?: string;
    onEndReached?: () => void;
    status: MediaListStatus;
    style?: StyleProp<ViewStyle>;
    onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
    /** Space under the last row, e.g. to scroll clear of a floating button. */
    bottomInset?: number;
}

export function GalleryGrid({
    items,
    albumId,
    cover,
    publicCoverKey,
    onEndReached,
    status,
    style,
    onScroll,
    bottomInset = 32,
}: GalleryGridProps) {
    const headerHeight = useHeaderHeight();
    const keyExtractor = useCallback((item: MediaListItem) => item.key, []);

    const renderItem = useCallback(({ item, index }: { item: MediaListItem; index: number }) => {
        const { paddingLeft, paddingRight } = getGalleryGridItemSpacing(index);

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
    }, [albumId]);

    const HeaderComponent = useCallback(() => (
        <GalleryGridHeader albumId={albumId} cover={cover} publicCoverKey={publicCoverKey} />
    ), [albumId, cover, publicCoverKey]);

    const EmptyComponent = useCallback(() => (
        <View style={{ flex: 1, marginTop: headerHeight }} />
    ), [headerHeight]);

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
                style={{ flex: 1, ...(style as ViewStyle) }}
                data={items}
                numColumns={NUM_COLUMNS}
                keyExtractor={keyExtractor}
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

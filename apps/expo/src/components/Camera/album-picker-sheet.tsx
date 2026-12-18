import { AlbumCoverImage } from "@/src/components/albums/album-list-card";
import PlatformIcon from "@/src/components/PlatformIcon/platform-icon";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { BottomSheet } from "@expo/ui/community/bottom-sheet";
import type { Album } from "@shutterspace/backend/types/Album";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

const SNAP_POINTS = ["60%", "100%"];
const COVER_SIZE = 44;

interface AlbumPickerSheetProps {
  open: boolean;
  albums: Album[];
  selectedAlbumId: string | undefined;
  /** More pages remain on the server; fetched as the list nears its end. */
  canLoadMore: boolean;
  isLoadingMore: boolean;
  onLoadMore: () => void;
  onPick: (album: Album) => void;
  onClose: () => void;
}

/** Every album the camera can save to, in Expo UI's native sheet. */
export function AlbumPickerSheet({
  open,
  onClose,
  ...listProps
}: AlbumPickerSheetProps) {
  const { colors } = useAppTheme();

  return (
    <BottomSheet
      index={open ? 0 : -1}
      snapPoints={SNAP_POINTS}
      enablePanDownToClose
      backgroundStyle={{ backgroundColor: colors.background }}
      onClose={onClose}
    >
      {/* Mounted only while open, so the cover lookups don't run behind the camera. */}
      {open ? <AlbumList {...listProps} /> : null}
    </BottomSheet>
  );
}

function AlbumList({
  albums,
  selectedAlbumId,
  canLoadMore,
  isLoadingMore,
  onLoadMore,
  onPick,
}: Omit<AlbumPickerSheetProps, "open" | "onClose">) {
  const { colors } = useAppTheme();

  return (
    <View style={styles.root}>
      <Text
        style={[styles.title, { color: colors.text }]}
        accessibilityRole="header"
      >
        Save to
      </Text>
      <FlatList
        testID="album-picker-list"
        data={albums}
        keyExtractor={(album) => album._id}
        onEndReached={canLoadMore ? onLoadMore : undefined}
        onEndReachedThreshold={0.5}
        contentContainerStyle={styles.listContent}
        renderItem={({ item }) => {
          const selected = item._id === selectedAlbumId;
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={item.title}
              accessibilityState={{ selected }}
              onPress={() => onPick(item)}
              style={({ pressed }) => [
                styles.row,
                selected && { backgroundColor: colors.grey3 },
                pressed && { opacity: 0.5 },
              ]}
            >
              <View style={[styles.cover, { borderColor: colors.border }]}>
                <AlbumCoverImage album={item} iconSize={20} />
              </View>
              <Text
                style={[styles.albumTitle, { color: colors.text }]}
                numberOfLines={1}
              >
                {item.title}
              </Text>
              {selected && (
                <PlatformIcon
                  name="checkmark"
                  size={18}
                  color={colors.primary}
                />
              )}
            </Pressable>
          );
        }}
        ListFooterComponent={
          isLoadingMore ? (
            <ActivityIndicator style={styles.footer} color={colors.caption} />
          ) : null
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingTop: 16 },
  title: {
    fontSize: 17,
    fontWeight: "600",
    textAlign: "center",
    paddingBottom: 8,
  },
  listContent: { paddingHorizontal: 12, paddingBottom: 16 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderRadius: 12,
    borderCurve: "continuous",
  },
  cover: {
    width: COVER_SIZE,
    height: COVER_SIZE,
    borderRadius: 8,
    borderCurve: "continuous",
    overflow: "hidden",
    borderWidth: StyleSheet.hairlineWidth,
  },
  albumTitle: { flex: 1, fontSize: 16 },
  footer: { paddingVertical: 16 },
});

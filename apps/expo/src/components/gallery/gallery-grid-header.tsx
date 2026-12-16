import { useAppTheme } from "@/src/context/AppThemeContext";
import useAlbumCover from "@/src/hooks/media/use-album-cover";
import { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import { AlbumCover } from "@shutterspace/backend/types/Album";
import { Image } from "expo-image";
import { Link } from "expo-router";
import { ActivityIndicator, StyleSheet, View } from "react-native";

export interface GalleryGridHeaderProps {
   albumId: Id<"albums">;
   cover?: AlbumCover;
   publicCoverKey?: string;
}

export function GalleryGridHeader({ albumId, cover, publicCoverKey }: GalleryGridHeaderProps) {
   const { colors } = useAppTheme();
   const { requesting, coverUrl, cacheKey } = useAlbumCover(albumId, { cover, publicCoverKey });

   return (
      <View testID="gallery-grid-header" style={[styles.cover, { backgroundColor: colors.placeholder }]}>
         <Link.AppleZoomTarget>
            {coverUrl && cacheKey ? (
               <Image
                  source={{ uri: coverUrl, cacheKey }}
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                  transition={0}
               />
            ) : requesting ? (
               <ActivityIndicator size="small" color={colors.caption} />
            ) : (
               <Image
                  source="sf:photo"
                  style={styles.placeholderIcon}
                  tintColor={colors.caption}
               />
            )}
         </Link.AppleZoomTarget>
      </View>
   );
}

const styles = StyleSheet.create({
   cover: {
      width: "100%",
      aspectRatio: 1,
      marginBottom: 2,
      justifyContent: "center",
      alignItems: "center",
      overflow: "hidden",
   },
   placeholderIcon: {
      width: 48,
      height: 48,
   },
});

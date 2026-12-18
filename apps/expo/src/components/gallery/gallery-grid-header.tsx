import { useAppTheme } from "@/src/context/AppThemeContext";
import useAlbumCover from "@/src/hooks/media/use-album-cover";
import { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import { AlbumCover } from "@shutterspace/backend/types/Album";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Link } from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
import { ActivityIndicator, StyleSheet, View } from "react-native";

export interface GalleryGridHeaderProps {
   albumId: Id<"albums">;
   cover?: AlbumCover;
   publicCoverKey?: string;
}

export function GalleryGridHeader({ albumId, cover, publicCoverKey }: GalleryGridHeaderProps) {
   const { colors } = useAppTheme();
   const { requesting, coverUrl, cacheKey } = useAlbumCover(albumId, { cover, publicCoverKey });
   const headerHeight = useHeaderHeight();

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
         {/* Scrim under the transparent header so its white title stays legible on any photo. */}
         {coverUrl && cacheKey ? (
            <LinearGradient
               testID="gallery-grid-header-scrim"
               colors={["rgba(0,0,0,0.55)", "rgba(0,0,0,0.25)", "rgba(0,0,0,0)"]}
               locations={[0, 0.55, 1]}
               style={[styles.scrim, { height: headerHeight + 48 }]}
               pointerEvents="none"
            />
         ) : null}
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
   scrim: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
   },
   placeholderIcon: {
      width: 48,
      height: 48,
   },
});

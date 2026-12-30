import useAlbumCover from "@/src/hooks/media/use-album-cover";
import { Id } from "@shutterspace/backend/convex/_generated/dataModel";
import { AlbumCover } from "@shutterspace/backend/types/Album";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { StyleSheet, View } from "react-native";

interface AlbumInvitationCoverProps {
    albumId: Id<'albums'>;
    cover?: AlbumCover;
    /** `invitation.publicCoverKey`: loads from the public covers domain when set. */
    publicCoverKey?: string;
    inviteCode?: string;
}

export default function AlbumInvitationCover({ albumId, cover, publicCoverKey, inviteCode }: AlbumInvitationCoverProps) {
    const { coverUrl, cacheKey } = useAlbumCover(albumId, { cover, publicCoverKey, inviteCode });

    return (
        <View style={StyleSheet.absoluteFill}>
            {coverUrl ? (
                <Image
                    source={{ uri: coverUrl, cacheKey }}
                    style={styles.image}
                    contentFit="cover"
                    cachePolicy={'memory-disk'}
                />
            ) : (<LinearGradient
                colors={['#1a3d3b', '#0a2f2e', '#051a19']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.gradient}
            >
                <View style={styles.blurOverlay} />
                <View style={styles.accentLight} />
            </LinearGradient>)}
        </View>
    );
}

const styles = StyleSheet.create({
    image: {
        width: '100%',
        height: '100%',
    },

    gradient: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    blurOverlay: {
        ...StyleSheet.absoluteFill,
        backgroundColor: 'rgba(9, 173, 169, 0.08)',
    },
    accentLight: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(9, 173, 169, 0.12)',
        opacity: 0.6,
    }
})

import { usePrewarmAlbumMedia } from "@/src/lib/albumMediaRegistry";
import type { Album } from "@shutterspace/backend/types/Album";
import { Link } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, type StyleProp, type ViewStyle } from "react-native";

interface AlbumLinkProps {
    album: Album;
    href: string;
    testID?: string;
    accessibilityLabel: string;
    style?: StyleProp<ViewStyle>;
    /** Link's asChild drops function styles, so press feedback is rendered by the child. */
    children: (state: { pressed: boolean }) => ReactNode;
}

/**
 * How every album tile opens its album: the zoom transition (from the child's
 * `Link.AppleZoom`) and a media prefetch on touch-down, so the grid is usually
 * loaded before the zoom lands.
 */
export function AlbumLink({ album, href, testID, accessibilityLabel, style, children }: AlbumLinkProps) {
    const prewarm = usePrewarmAlbumMedia();

    return (
        <Link href={href} asChild>
            <Pressable
                testID={testID}
                accessibilityRole="button"
                accessibilityLabel={accessibilityLabel}
                onPressIn={() => prewarm(album._id)}
                style={style}
            >
                {children}
            </Pressable>
        </Link>
    );
}

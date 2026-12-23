import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { Image, StyleSheet, Text, TouchableOpacity } from "react-native";
import { useAppTheme } from "../context/AppThemeContext";

interface AvatarProps {
    nickname: string;
    avatarKey?: string;
    ssoAvatarUrl?: string;
    localUri?: string;
    size?: number;
    onPress?: () => void;
    onLongPress?: () => void;
}

export default function Avatar({
    nickname,
    avatarKey,
    ssoAvatarUrl,
    localUri,
    size = 40,
    onPress,
    onLongPress,
}: AvatarProps) {
    const { colors } = useAppTheme();

    const [imageError, setImageError] = useState(false);

    async function handlePress() {
        if (onPress) {
            await Haptics.selectionAsync();
            onPress();
        }
    }

    const containerStyle = {
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: colors.secondary + '60',
        borderColor: colors.border,
    };

    // A just-picked photo previews first, then the uploaded avatar; the sign-in photo is only a fallback.
    const avatarUrl = localUri || (avatarKey ? `https://avatar.shutterspace.app/${avatarKey}` : null) || ssoAvatarUrl;

    return (
        <TouchableOpacity onPress={handlePress} onLongPress={onLongPress} style={[styles.container, containerStyle]}>
            {avatarUrl && !imageError ? (
                <Image
                    key={avatarUrl}
                    source={{ uri: avatarUrl }}
                    style={{ width: '100%', height: '100%' }}
                    resizeMode='cover'
                    onError={(error) => {
                        console.error('Avatar image failed to load:', error);
                        setImageError(true);
                    }}
                />
            ) : (
                <Text style={[styles.initial, { color: colors.text }]}>{nickname.charAt(0).toUpperCase()}</Text>
            )}
        </TouchableOpacity>
    );
}

const styles = StyleSheet.create({
    container: {
        overflow: 'hidden',
        borderWidth: 1,
        alignItems: 'center',
        justifyContent: 'center'
    },

    initial: {
        fontSize: 18,
        fontWeight: '600',
    },
});

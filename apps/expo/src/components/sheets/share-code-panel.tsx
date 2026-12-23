import PlatformIcon from "@/src/components/PlatformIcon/platform-icon";
import type { PlatformIconName } from "@/src/components/PlatformIcon/platform-icon.types";
import { useAppTheme } from "@/src/context/AppThemeContext";
import * as Clipboard from "expo-clipboard";
import { File, Paths } from "expo-file-system";
import * as Haptics from "expo-haptics";
import { Asset, requestPermissionsAsync } from "expo-media-library";
import { useEffect, useRef, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    Linking,
    Platform,
    Pressable,
    Share,
    StyleSheet,
    Text,
    View,
    type StyleProp,
    type ViewStyle,
} from "react-native";
import QRCode from "react-native-qrcode-svg";
import { sheetCardStyle } from "./sheet-card";

/** Space between the QR card and the tiles, and between tiles. */
const GROUP_GAP = 8;
const QR_CARD_PADDING = 12;
const QR_QUIET_ZONE = 8;
const TILE_HEIGHT = 72;
/** How long "Copied" / "Saved" stay before the tile resets. */
const CONFIRM_MS = 1500;

/** What `react-native-qrcode-svg` hands to `getRef`: its react-native-svg root. */
type QRCodeRef = { toDataURL: (callback: (base64: string) => void) => void };

interface ShareCodePanelProps {
    /** The link the QR code encodes and the tiles share; undefined while it loads. */
    url: string | undefined;
    /** Width of the QR card and the tile row together. */
    width: number;
    /** Text sent with the link, e.g. `Add me on Shutterspace`. */
    shareMessage: string;
    /** File name for the saved image, without extension. */
    fileName: string;
    /** Read out for the QR code, e.g. "Your friend QR code". */
    qrLabel: string;
    /** Prefix for test IDs: `{prefix}-qr`, `-share`, `-copy`, `-download`. */
    testIDPrefix: string;
    style?: StyleProp<ViewStyle>;
}

/**
 * A scannable QR code for a link, with Share, Copy Link and Download below it.
 * Used wherever someone hands out a code: their friend code, an album invite.
 */
export function ShareCodePanel({
    url,
    width,
    shareMessage,
    fileName,
    qrLabel,
    testIDPrefix,
    style,
}: ShareCodePanelProps) {
    const { colors } = useAppTheme();
    const qrRef = useRef<QRCodeRef | null>(null);
    const [copied, setCopied] = useConfirmation();
    const [saved, setSaved] = useConfirmation();
    const [saving, setSaving] = useState(false);

    // react-native-qrcode-svg draws the quiet zone outside `size`.
    const qrSize = width - QR_CARD_PADDING * 2 - QR_QUIET_ZONE * 2;

    const shareLink = async () => {
        if (!url) return;
        void Haptics.selectionAsync();
        try {
            // iOS shares `url` as its own item, so repeating it in the text would
            // send the link twice. Android ignores `url` and only sends `message`.
            await Share.share(
                Platform.OS === "ios" ? { message: shareMessage, url } : { message: `${shareMessage}: ${url}` },
            );
        } catch (error) {
            console.error("Couldn't share link:", error);
        }
    };

    const copyLink = async () => {
        if (!url) return;
        await Clipboard.setStringAsync(url);
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        setCopied();
    };

    const downloadImage = async () => {
        const qr = qrRef.current;
        if (!qr || saving) return;

        const permission = await requestPermissionsAsync(true);
        if (!permission.granted) {
            Alert.alert("Allow Photos Access", "Shutterspace needs permission to save this code to your library.", [
                { text: "Not Now", style: "cancel" },
                { text: "Open Settings", onPress: () => void Linking.openSettings() },
            ]);
            return;
        }

        setSaving(true);
        qr.toDataURL(async (base64) => {
            const file = new File(Paths.cache, `${fileName}.png`);
            try {
                file.create({ overwrite: true });
                file.write(base64, { encoding: "base64" });
                await Asset.create(file.uri);
                void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                setSaved();
            } catch (error) {
                console.error("Couldn't save QR code:", error);
                Alert.alert("Couldn't Save Image", "Please try again.");
            } finally {
                if (file.exists) file.delete();
                setSaving(false);
            }
        });
    };

    return (
        <View style={[styles.panel, { width }, style]}>
            <View
                testID={`${testIDPrefix}-qr`}
                accessible
                accessibilityLabel={qrLabel}
                style={[
                    sheetCardStyle(colors),
                    styles.qrCard,
                    // Dark-on-light scans best, so the QR card stays white in dark mode too.
                    { backgroundColor: "#FFFFFF" },
                ]}
            >
                {url ? (
                    <QRCode
                        value={url}
                        size={qrSize}
                        backgroundColor="#FFFFFF"
                        color="#000000"
                        // Keeps a saved image scannable on any background.
                        quietZone={QR_QUIET_ZONE}
                        getRef={(ref: QRCodeRef | null) => {
                            qrRef.current = ref;
                        }}
                    />
                ) : (
                    <View style={{ width: qrSize + QR_QUIET_ZONE * 2, height: qrSize + QR_QUIET_ZONE * 2, ...styles.centered }}>
                        <ActivityIndicator color="#6C757D" />
                    </View>
                )}
            </View>

            <View style={styles.tiles}>
                <ShareTile testID={`${testIDPrefix}-share`} icon="share" label="Share" onPress={shareLink} disabled={!url} />
                <ShareTile
                    testID={`${testIDPrefix}-copy`}
                    icon={copied ? "checkmark" : "copy"}
                    label={copied ? "Copied" : "Copy Link"}
                    onPress={copyLink}
                    disabled={!url}
                />
                <ShareTile
                    testID={`${testIDPrefix}-download`}
                    icon={saved ? "checkmark" : "save"}
                    label={saved ? "Saved" : "Download"}
                    onPress={downloadImage}
                    disabled={!url || saving}
                />
            </View>
        </View>
    );
}

/** A flag that turns itself off after `CONFIRM_MS`, for "Copied" / "Saved". */
function useConfirmation(): [boolean, () => void] {
    const [on, setOn] = useState(false);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
    useEffect(() => () => {
        if (timer.current) clearTimeout(timer.current);
    }, []);
    const confirm = () => {
        if (timer.current) clearTimeout(timer.current);
        setOn(true);
        timer.current = setTimeout(() => setOn(false), CONFIRM_MS);
    };
    return [on, confirm];
}

function ShareTile({
    icon,
    label,
    onPress,
    disabled,
    testID,
}: {
    icon: PlatformIconName;
    label: string;
    onPress: () => void;
    disabled?: boolean;
    testID?: string;
}) {
    const { colors } = useAppTheme();
    return (
        <Pressable
            testID={testID}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{ disabled }}
            disabled={disabled}
            onPress={onPress}
            style={({ pressed }) => [
                sheetCardStyle(colors),
                styles.tile,
                (pressed || disabled) && { opacity: 0.6 },
            ]}
        >
            <PlatformIcon name={icon} size={22} color={colors.text} />
            <Text style={[styles.tileLabel, { color: colors.text }]} numberOfLines={1}>
                {label}
            </Text>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    panel: {
        gap: GROUP_GAP,
    },
    qrCard: {
        padding: QR_CARD_PADDING,
        alignItems: "center",
    },
    centered: {
        alignItems: "center",
        justifyContent: "center",
    },
    tiles: {
        flexDirection: "row",
        gap: GROUP_GAP,
    },
    tile: {
        flex: 1,
        height: TILE_HEIGHT,
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
    },
    tileLabel: {
        fontSize: 13,
        fontWeight: "600",
    },
});

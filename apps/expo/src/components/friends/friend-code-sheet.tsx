import { QrScanReveal } from "@/src/components/Camera/qr-scan-reveal";
import PlatformIcon from "@/src/components/PlatformIcon/platform-icon";
import type { PlatformIconName } from "@/src/components/PlatformIcon/platform-icon.types";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { parseScannedCode, type ScannedCode } from "@/src/lib/shareCodeLink";
import { shareProfileUrl, useMyShareCode } from "@/src/lib/shareProfile";
import { BottomSheet, BottomSheetView } from "@expo/ui/community/bottom-sheet";
import * as Clipboard from "expo-clipboard";
import { File, Paths } from "expo-file-system";
import * as Haptics from "expo-haptics";
import { Asset, requestPermissionsAsync } from "expo-media-library";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { ActivityIndicator, Alert, Linking, Pressable, Share, StyleSheet, Text, View } from "react-native";
import QRCode from "react-native-qrcode-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** The QR card and the action tiles share this width, so they read as one group. */
const GROUP_WIDTH = 260;
const GROUP_GAP = 8;
const CARD_RADIUS = 22;
const CARD_PADDING = 12;
const QR_QUIET_ZONE = 8;
/** react-native-qrcode-svg draws the quiet zone outside `size`. */
const QR_SIZE = GROUP_WIDTH - CARD_PADDING * 2 - QR_QUIET_ZONE * 2;
/**
 * The sheet draws past its content: the grabber strip above it, and the bottom
 * safe area below (measured on iOS). The scanner bleeds into both.
 */
const BLEED_TOP = 15;
/** Let the sheet finish dismissing before presenting the scanned link's screen. */
const SHEET_DISMISS_MS = 400;

/** What `react-native-qrcode-svg` hands to `getRef`: its react-native-svg root. */
type QRCodeRef = { toDataURL: (callback: (base64: string) => void) => void };

interface FriendCodeSheetProps {
    open: boolean;
    onClose: () => void;
}

/**
 * The viewer's friend code and a scanner for someone else's, in one native
 * sheet sized to the code. The top-left button grows a circle into a camera
 * view filling the sheet; scanning a friend link (or album invite) closes the
 * sheet and opens it.
 */
export function FriendCodeSheet({ open, onClose }: FriendCodeSheetProps) {
    const { colors } = useAppTheme();

    const onScanned = (scanned: ScannedCode) => {
        onClose();
        setTimeout(() => {
            if (scanned.kind === "friend") {
                router.push({ pathname: "/(home)/shareId/[code]", params: { code: scanned.code } });
            } else {
                router.push({ pathname: "/(home)/invite/[code]", params: { code: scanned.code } });
            }
        }, SHEET_DISMISS_MS);
    };

    return (
        <BottomSheet
            index={open ? 0 : -1}
            enablePanDownToClose
            backgroundStyle={{ backgroundColor: colors.background }}
            onClose={onClose}
        >
            {/* Mounted only while open: no profile query, code creation or camera behind the screen. */}
            {open ? (
                <BottomSheetView>
                    <FriendCodeContent onScanned={onScanned} />
                </BottomSheetView>
            ) : null}
        </BottomSheet>
    );
}

function FriendCodeContent({ onScanned }: { onScanned: (scanned: ScannedCode) => void }) {
    const bleedBottom = useSafeAreaInsets().bottom;

    return (
        <QrScanReveal
            groupWidth={GROUP_WIDTH}
            minMargin={GROUP_GAP * 2}
            bleedTop={BLEED_TOP}
            bleedBottom={bleedBottom}
            parse={parseScannedCode}
            onScanned={onScanned}
            hint="Point at a friend's Shutterspace code"
            rejectedHint="That isn't a Shutterspace code."
            permissionText="Allow camera access to scan a friend's code."
        >
            {(layout) => (
                // Same visible margin on all four sides: the sheet already adds BLEED_TOP above and the safe area below.
                <ShareCodePanel
                    hidden={layout.hidden}
                    margin={layout.margin}
                    paddingTop={layout.paddingTop}
                    paddingBottom={layout.paddingBottom}
                />
            )}
        </QrScanReveal>
    );
}

/** The QR code and what you can do with it. Its size sets the sheet's height. */
function ShareCodePanel({
    hidden,
    margin,
    paddingTop,
    paddingBottom,
}: {
    hidden: boolean;
    margin: number;
    paddingTop: number;
    paddingBottom: number;
}) {
    const { colors } = useAppTheme();
    const code = useMyShareCode();
    const qrRef = useRef<QRCodeRef | null>(null);
    const [copied, setCopied] = useState(false);
    const [saving, setSaving] = useState(false);
    const [saved, setSaved] = useState(false);

    const url = code ? shareProfileUrl(code) : undefined;

    const flash = (set: (value: boolean) => void) => {
        set(true);
        setTimeout(() => set(false), 1500);
    };

    const shareLink = async () => {
        if (!url) return;
        void Haptics.selectionAsync();
        try {
            await Share.share({ message: `Add me on Shutterspace: ${url}`, url });
        } catch (error) {
            console.error("Couldn't share profile link:", error);
        }
    };

    const copyLink = async () => {
        if (!url) return;
        await Clipboard.setStringAsync(url);
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        flash(setCopied);
    };

    const downloadImage = async () => {
        const qr = qrRef.current;
        if (!qr || saving) return;

        const permission = await requestPermissionsAsync(true);
        if (!permission.granted) {
            Alert.alert("Allow Photos Access", "Shutterspace needs permission to save your code to your library.", [
                { text: "Not Now", style: "cancel" },
                { text: "Open Settings", onPress: () => void Linking.openSettings() },
            ]);
            return;
        }

        setSaving(true);
        qr.toDataURL(async (base64) => {
            const file = new File(Paths.cache, "shutterspace-friend-code.png");
            try {
                file.create({ overwrite: true });
                file.write(base64, { encoding: "base64" });
                await Asset.create(file.uri);
                void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                flash(setSaved);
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
        <View
            style={[styles.panel, { paddingHorizontal: margin, paddingTop, paddingBottom }]}
            // Under the scanner, it shouldn't be read out or focused.
            accessibilityElementsHidden={hidden}
            importantForAccessibility={hidden ? "no-hide-descendants" : "auto"}
        >
            <View
                testID="friend-code-qr"
                accessible
                accessibilityLabel="Your friend QR code"
                style={[styles.card, styles.qrCard, { borderColor: colors.border }]}
            >
                {url ? (
                    <QRCode
                        value={url}
                        size={QR_SIZE}
                        // Dark-on-light scans best whatever the theme; the quiet zone keeps a saved image scannable.
                        backgroundColor="#FFFFFF"
                        color="#000000"
                        quietZone={QR_QUIET_ZONE}
                        getRef={(ref: QRCodeRef | null) => {
                            qrRef.current = ref;
                        }}
                    />
                ) : (
                    <View style={styles.qrPlaceholder}>
                        <ActivityIndicator color="#6C757D" />
                    </View>
                )}
            </View>

            <View style={styles.actions}>
                <ActionButton testID="friend-code-share" icon="share" label="Share" onPress={shareLink} disabled={!url} />
                <ActionButton
                    testID="friend-code-copy"
                    icon={copied ? "checkmark" : "copy"}
                    label={copied ? "Copied" : "Copy Link"}
                    onPress={copyLink}
                    disabled={!url}
                />
                <ActionButton
                    testID="friend-code-download"
                    icon={saved ? "checkmark" : "save"}
                    label={saved ? "Saved" : "Download"}
                    onPress={downloadImage}
                    disabled={!url || saving}
                />
            </View>
        </View>
    );
}

function ActionButton({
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
                styles.card,
                styles.tile,
                { backgroundColor: colors.surface, borderColor: colors.border },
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
        alignItems: "center",
        gap: GROUP_GAP,
    },
    /** Shared by the QR card and the tiles. */
    card: {
        borderRadius: CARD_RADIUS,
        borderCurve: "continuous",
        borderWidth: StyleSheet.hairlineWidth,
    },
    qrCard: {
        width: GROUP_WIDTH,
        padding: CARD_PADDING,
        alignItems: "center",
        // Dark-on-light scans best, so the QR card stays white in dark mode too.
        backgroundColor: "#FFFFFF",
    },
    qrPlaceholder: {
        width: QR_SIZE + QR_QUIET_ZONE * 2,
        height: QR_SIZE + QR_QUIET_ZONE * 2,
        alignItems: "center",
        justifyContent: "center",
    },
    actions: {
        width: GROUP_WIDTH,
        flexDirection: "row",
        gap: GROUP_GAP,
    },
    tile: {
        flex: 1,
        height: 72,
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
    },
    tileLabel: {
        fontSize: 13,
        fontWeight: "600",
    },
});

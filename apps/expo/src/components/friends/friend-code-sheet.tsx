import CameraEdgeMarks from "@/src/components/Camera/camera-edge-marks";
import PlatformIcon from "@/src/components/PlatformIcon/platform-icon";
import type { PlatformIconName } from "@/src/components/PlatformIcon/platform-icon.types";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { parseScannedCode, type ScannedCode } from "@/src/lib/shareCodeLink";
import { shareProfileUrl, useMyShareCode } from "@/src/lib/shareProfile";
import { BottomSheet, BottomSheetView } from "@expo/ui/community/bottom-sheet";
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from "expo-camera";
import * as Clipboard from "expo-clipboard";
import Constants from "expo-constants";
import { File, Paths } from "expo-file-system";
import * as Haptics from "expo-haptics";
import { Asset, requestPermissionsAsync } from "expo-media-library";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Linking, Pressable, Share, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import QRCode from "react-native-qrcode-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

/** The QR card and the action tiles share this width, so they read as one group. */
const GROUP_WIDTH = 260;
const GROUP_GAP = 8;
const CARD_RADIUS = 22;
const CARD_PADDING = 12;
const QR_QUIET_ZONE = 8;
/** react-native-qrcode-svg draws the quiet zone outside `size`. */
const QR_SIZE = GROUP_WIDTH - CARD_PADDING * 2 - QR_QUIET_ZONE * 2;
const FRAME_SIZE = 220;
const REVEAL_MS = 380;
/**
 * The sheet draws past its content: the grabber strip above it, and the bottom
 * safe area below (measured on iOS). The camera bleeds into both so it fills
 * the whole visible sheet; the sheet's own shape clips its corners.
 */
const BLEED_TOP = 15;
const TOGGLE_SIZE = 40;
/** The toggle's distance from the sheet's visible left and top edges, equal on both. */
const TOGGLE_INSET = 16;
/** In content coordinates, which start BLEED_TOP below the sheet's top edge. */
const TOGGLE_TOP = TOGGLE_INSET - BLEED_TOP;
/** Where the reveal circle grows from: the toggle button's center, in content coordinates. */
const ORIGIN_X = TOGGLE_INSET + TOGGLE_SIZE / 2;
const ORIGIN_Y = TOGGLE_TOP + TOGGLE_SIZE / 2;
/** Let the sheet finish dismissing before presenting the scanned link's screen. */
const SHEET_DISMISS_MS = 400;
const BRACKET = 26;
const BRACKET_THICKNESS = 4;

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
    const { colors } = useAppTheme();
    const [size, setSize] = useState({ width: 0, height: 0 });
    const [scanning, setScanning] = useState(false);
    // Stays mounted through the closing animation, then unmounts so the camera turns off.
    const [cameraMounted, setCameraMounted] = useState(false);
    const [permission, requestPermission] = useCameraPermissions();
    const reveal = useSharedValue(0);
    const bleedBottom = useSafeAreaInsets().bottom;
    const windowWidth = useWindowDimensions().width;
    const unmountTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => () => {
        if (unmountTimer.current) clearTimeout(unmountTimer.current);
    }, []);

    const toggleScanner = () => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        if (unmountTimer.current) clearTimeout(unmountTimer.current);
        const easing = Easing.out(Easing.cubic);

        if (!scanning) {
            setCameraMounted(true);
            setScanning(true);
            reveal.value = withTiming(1, { duration: REVEAL_MS, easing });
            if (permission && !permission.granted && permission.canAskAgain) void requestPermission();
        } else {
            setScanning(false);
            reveal.value = withTiming(0, { duration: REVEAL_MS, easing });
            unmountTimer.current = setTimeout(() => setCameraMounted(false), REVEAL_MS);
        }
    };

    // Before the first layout, estimate from the window (floating sheets are a little narrower).
    const sheetWidth = size.width || windowWidth;
    const groupMargin = Math.max(GROUP_GAP * 2, (sheetWidth - GROUP_WIDTH) / 2);

    // Large enough at full reveal to cover the corner farthest from the origin.
    const maxRadius = Math.hypot(
        Math.max(ORIGIN_X, size.width - ORIGIN_X),
        Math.max(ORIGIN_Y + BLEED_TOP, size.height + bleedBottom - ORIGIN_Y),
    );

    const circleStyle = useAnimatedStyle(() => {
        const radius = TOGGLE_SIZE / 2 + reveal.value * (maxRadius - TOGGLE_SIZE / 2);
        return {
            left: ORIGIN_X - radius,
            top: ORIGIN_Y - radius,
            width: radius * 2,
            height: radius * 2,
            borderRadius: radius,
            opacity: reveal.value === 0 ? 0 : 1,
        };
    });
    // Counter-offset so the camera stays pinned to the sheet while the circle grows around it.
    const cameraStyle = useAnimatedStyle(() => {
        const radius = TOGGLE_SIZE / 2 + reveal.value * (maxRadius - TOGGLE_SIZE / 2);
        return { left: radius - ORIGIN_X, top: radius - ORIGIN_Y - BLEED_TOP };
    });

    return (
        <View
            onLayout={(event) => {
                const { width, height } = event.nativeEvent.layout;
                setSize({ width, height });
            }}
        >
            <ShareCodePanel
                hidden={scanning}
                // Same visible margin on all four sides: the sheet already adds BLEED_TOP above and the safe area below.
                margin={groupMargin}
                paddingTop={Math.max(0, groupMargin - BLEED_TOP)}
                paddingBottom={Math.max(0, groupMargin - bleedBottom)}
            />

            {cameraMounted ? (
                <Animated.View testID="scanner-reveal" style={[styles.circle, circleStyle]}>
                    <Animated.View style={[
                            styles.camera,
                            { width: size.width, height: size.height + BLEED_TOP + bleedBottom },
                            cameraStyle,
                        ]}>
                        <ScannerView
                            active={scanning}
                            permission={permission}
                            requestPermission={requestPermission}
                            onScanned={onScanned}
                        />
                    </Animated.View>
                </Animated.View>
            ) : null}

            <Pressable
                testID="scanner-toggle"
                accessibilityRole="button"
                accessibilityLabel={scanning ? "Back" : "Scan a code"}
                hitSlop={8}
                onPress={toggleScanner}
                style={({ pressed }) => [
                    styles.toggle,
                    { backgroundColor: scanning ? "rgba(255,255,255,0.2)" : colors.grey2 },
                    pressed && { opacity: 0.7 },
                ]}
            >
                <PlatformIcon name={scanning ? "chevronLeft" : "scan"} size={20} color={scanning ? "#FFFFFF" : colors.text} />
            </Pressable>
        </View>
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

function ScannerView({
    active,
    permission,
    requestPermission,
    onScanned,
}: {
    active: boolean;
    permission: ReturnType<typeof useCameraPermissions>[0];
    requestPermission: () => Promise<unknown>;
    onScanned: (scanned: ScannedCode) => void;
}) {
    const { colors } = useAppTheme();
    const [unrecognized, setUnrecognized] = useState(false);
    const handled = useRef(false);
    const lastRejected = useRef<string | null>(null);

    // Fires many times a second while a code is in view.
    const onBarcodeScanned = ({ data }: BarcodeScanningResult) => {
        if (handled.current || !active) return;
        const scanned = parseScannedCode(data);
        if (!scanned) {
            if (lastRejected.current !== data) {
                lastRejected.current = data;
                setUnrecognized(true);
                void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
            }
            return;
        }
        handled.current = true;
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        onScanned(scanned);
    };

    const hint = unrecognized
        ? "That isn't a Shutterspace code."
        : "Point at a friend's Shutterspace code";

    // The simulator draws no camera feed: mark the edges where it would render.
    if (!Constants.isDevice) {
        return (
            <View testID="scanner-simulator" style={[styles.fill, styles.centered]}>
                <CameraEdgeMarks />
                <Text style={styles.simulatorLabel}>Simulated camera</Text>
            </View>
        );
    }

    if (!permission) return <View style={styles.fill} />;

    if (!permission.granted) {
        return (
            <View style={[styles.fill, styles.centered, styles.permission]}>
                <PlatformIcon name="camera" size={30} color="#FFFFFF" />
                <Text style={styles.permissionText}>Allow camera access to scan a friend&apos;s code.</Text>
                <Pressable
                    testID="scanner-allow-camera"
                    accessibilityRole="button"
                    onPress={() => (permission.canAskAgain ? requestPermission() : Linking.openSettings())}
                    style={({ pressed }) => [
                        styles.permissionButton,
                        { backgroundColor: colors.primary },
                        pressed && { opacity: 0.8 },
                    ]}
                >
                    <Text style={styles.permissionButtonText}>
                        {permission.canAskAgain ? "Allow Camera" : "Open Settings"}
                    </Text>
                </Pressable>
            </View>
        );
    }

    return (
        <View style={styles.fill}>
            <CameraView
                style={styles.fill}
                facing="back"
                active={active}
                barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
                onBarcodeScanned={onBarcodeScanned}
            />
            <View pointerEvents="none" style={[styles.fill, styles.centered]}>
                <View style={styles.frame}>
                    <View style={[styles.bracket, styles.topLeft]} />
                    <View style={[styles.bracket, styles.topRight]} />
                    <View style={[styles.bracket, styles.bottomLeft]} />
                    <View style={[styles.bracket, styles.bottomRight]} />
                </View>
            </View>
            <View pointerEvents="none" style={styles.hintWrap}>
                <Text
                    accessibilityLiveRegion="polite"
                    style={[styles.hint, unrecognized && { color: "#FFD60A" }]}
                >
                    {hint}
                </Text>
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
    toggle: {
        position: "absolute",
        top: TOGGLE_TOP,
        left: TOGGLE_INSET,
        width: TOGGLE_SIZE,
        height: TOGGLE_SIZE,
        borderRadius: TOGGLE_SIZE / 2,
        alignItems: "center",
        justifyContent: "center",
    },
    circle: {
        position: "absolute",
        overflow: "hidden",
        backgroundColor: "#000000",
    },
    camera: {
        position: "absolute",
    },
    fill: {
        ...StyleSheet.absoluteFill,
    },
    centered: {
        alignItems: "center",
        justifyContent: "center",
    },
    simulatorLabel: {
        color: "#888888",
        fontSize: 15,
    },
    permission: {
        gap: 14,
        padding: 32,
    },
    permissionText: {
        color: "#FFFFFF",
        fontSize: 16,
        lineHeight: 22,
        textAlign: "center",
    },
    permissionButton: {
        height: 44,
        paddingHorizontal: 22,
        borderRadius: 22,
        alignItems: "center",
        justifyContent: "center",
    },
    permissionButtonText: {
        color: "#FFFFFF",
        fontSize: 16,
        fontWeight: "600",
    },
    frame: {
        width: FRAME_SIZE,
        height: FRAME_SIZE,
    },
    bracket: {
        position: "absolute",
        width: BRACKET,
        height: BRACKET,
        borderColor: "#FFFFFF",
    },
    topLeft: {
        top: 0,
        left: 0,
        borderTopWidth: BRACKET_THICKNESS,
        borderLeftWidth: BRACKET_THICKNESS,
        borderTopLeftRadius: 12,
    },
    topRight: {
        top: 0,
        right: 0,
        borderTopWidth: BRACKET_THICKNESS,
        borderRightWidth: BRACKET_THICKNESS,
        borderTopRightRadius: 12,
    },
    bottomLeft: {
        bottom: 0,
        left: 0,
        borderBottomWidth: BRACKET_THICKNESS,
        borderLeftWidth: BRACKET_THICKNESS,
        borderBottomLeftRadius: 12,
    },
    bottomRight: {
        bottom: 0,
        right: 0,
        borderBottomWidth: BRACKET_THICKNESS,
        borderRightWidth: BRACKET_THICKNESS,
        borderBottomRightRadius: 12,
    },
    hintWrap: {
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 16,
        alignItems: "center",
    },
    hint: {
        color: "#FFFFFF",
        fontSize: 14,
        fontWeight: "600",
        paddingHorizontal: 14,
        paddingVertical: 7,
        borderRadius: 999,
        overflow: "hidden",
        backgroundColor: "rgba(0,0,0,0.5)",
    },
});

import { SHEET_INSET, useSheetWidth } from "@/src/components/sheets";
import { FittedSheet } from "@/src/components/sheets/fitted-sheet";
import { QrScanReveal } from "@/src/components/sheets/qr-scan-reveal";
import { ShareCodePanel } from "@/src/components/sheets/share-code-panel";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { parseScannedCode, type ScannedCode } from "@/src/lib/shareCodeLink";
import { shareProfileUrl, useMyShareCode } from "@/src/lib/shareProfile";
import { router } from "expo-router";
import { useState } from "react";
import { Platform, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** The QR card and the share tiles share this width, so they read as one group. */
const GROUP_WIDTH = 260;
/**
 * The sheet draws past its content: the grabber strip above it, and the bottom
 * safe area below (measured on iOS). The scanner bleeds into both. On Android the
 * content starts at the sheet's top edge, and can't draw into the space below it.
 */
const BLEED_TOP = Platform.OS === "ios" ? 15 : 0;
/** Let the sheet finish dismissing before presenting the scanned link's screen. */
const SHEET_DISMISS_MS = 400;

interface FriendCodeSheetProps {
    open: boolean;
    onClose: () => void;
}

/**
 * The viewer's friend code and a scanner for someone else's, in one native
 * sheet sized to the code (a centered card on iPad, Material's max-width sheet
 * on Android tablets). The top-left button grows a circle into a camera
 * view filling the sheet; scanning a friend link (or album invite) closes the
 * sheet and opens it.
 */
export function FriendCodeSheet({ open, onClose }: FriendCodeSheetProps) {
    const { colors } = useAppTheme();
    // A phone-sized card on tablets, not the window's width.
    const { sheetWidth, isTablet } = useSheetWidth();

    const [scannerCovers, setScannerCovers] = useState(false);

    const close = () => {
        setScannerCovers(false);
        onClose();
    };

    const onScanned = (scanned: ScannedCode) => {
        close();
        setTimeout(() => {
            if (scanned.kind === "friend") {
                router.push({ pathname: "/(home)/shareId/[code]", params: { code: scanned.code } });
            } else {
                router.push({ pathname: "/(home)/invite/[code]", params: { code: scanned.code } });
            }
        }, SHEET_DISMISS_MS);
    };

    return (
        <FittedSheet
            isPresented={open}
            onDismiss={close}
            backgroundColor={colors.background}
            insetColor={scannerCovers ? "#000000" : undefined}
            width={sheetWidth}
        >
            {/* Mounted only while open: no profile query, code creation or camera behind the screen. */}
            {open ? (
                <FriendCodeContent
                    sheetWidth={sheetWidth}
                    floating={isTablet && Platform.OS === "ios"}
                    onScanned={onScanned}
                    onScannerCoveredChange={setScannerCovers}
                />
            ) : null}
        </FittedSheet>
    );
}

function FriendCodeContent({
    sheetWidth,
    floating,
    onScanned,
    onScannerCoveredChange,
}: {
    sheetWidth: number;
    /** iPad's sheet is a floating card: no home-indicator safe area below the content. */
    floating: boolean;
    onScanned: (scanned: ScannedCode) => void;
    onScannerCoveredChange: (covered: boolean) => void;
}) {
    const safeBottom = useSafeAreaInsets().bottom;
    /** Space the sheet adds below the content: the home indicator or navigation bar. */
    const sheetBottomInset = floating ? 0 : safeBottom;
    const bleedBottom = Platform.OS === "ios" ? sheetBottomInset : 0;

    return (
        <QrScanReveal
            groupWidth={GROUP_WIDTH}
            minMargin={SHEET_INSET}
            sheetWidth={sheetWidth}
            bleedTop={BLEED_TOP}
            bleedBottom={bleedBottom}
            parse={parseScannedCode}
            onScanned={onScanned}
            onCoveredChange={onScannerCoveredChange}
            hint="Point at a friend's Shutterspace code"
            rejectedHint="That isn't a Shutterspace code."
            permissionText="Allow camera access to scan a friend's code."
        >
            {(layout) => (
                // Same visible margin on all four sides: the sheet already adds BLEED_TOP above and sheetBottomInset below.
                <View
                    style={{
                        alignItems: "center",
                        paddingHorizontal: layout.margin,
                        paddingTop: layout.paddingTop,
                        paddingBottom: Math.max(0, layout.margin - sheetBottomInset),
                    }}
                    // Under the scanner, it shouldn't be read out or focused.
                    accessibilityElementsHidden={layout.hidden}
                    importantForAccessibility={layout.hidden ? "no-hide-descendants" : "auto"}
                >
                    <MyFriendCode />
                </View>
            )}
        </QrScanReveal>
    );
}

/** The viewer's friend code as a QR code, with share options. */
function MyFriendCode() {
    const code = useMyShareCode();
    return (
        <ShareCodePanel
            url={code ? shareProfileUrl(code) : undefined}
            width={GROUP_WIDTH}
            shareMessage="Add me on Shutterspace"
            fileName="shutterspace-friend-code"
            qrLabel="Your friend QR code"
            testIDPrefix="friend-code"
        />
    );
}

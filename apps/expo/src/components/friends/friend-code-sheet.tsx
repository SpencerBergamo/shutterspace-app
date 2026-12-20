import { SHEET_INSET } from "@/src/components/sheets";
import { QrScanReveal } from "@/src/components/sheets/qr-scan-reveal";
import { ShareCodePanel } from "@/src/components/sheets/share-code-panel";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { parseScannedCode, type ScannedCode } from "@/src/lib/shareCodeLink";
import { shareProfileUrl, useMyShareCode } from "@/src/lib/shareProfile";
import { BottomSheet, BottomSheetView } from "@expo/ui/community/bottom-sheet";
import { router } from "expo-router";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** The QR card and the share tiles share this width, so they read as one group. */
const GROUP_WIDTH = 260;
/**
 * The sheet draws past its content: the grabber strip above it, and the bottom
 * safe area below (measured on iOS). The scanner bleeds into both.
 */
const BLEED_TOP = 15;
/** Let the sheet finish dismissing before presenting the scanned link's screen. */
const SHEET_DISMISS_MS = 400;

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
            minMargin={SHEET_INSET}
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
                <View
                    style={{
                        alignItems: "center",
                        paddingHorizontal: layout.margin,
                        paddingTop: layout.paddingTop,
                        paddingBottom: layout.paddingBottom,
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

import PlatformIcon from "@/src/components/PlatformIcon/platform-icon";
import type { PlatformIconName } from "@/src/components/PlatformIcon/platform-icon.types";
import {
  concentricRadius,
  SHEET_CARD_RADIUS,
  sheetCorner,
  useFormSheetBottomInset,
} from "@/src/components/sheets";
import {
  QrScanReveal,
  SCAN_TOGGLE_INSET,
  SCAN_TOGGLE_SIZE,
} from "@/src/components/sheets/qr-scan-reveal";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { parseInviteInput } from "@/src/lib/inviteCode";
import { parseScannedCode } from "@/src/lib/shareCodeLink";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** Every row shares this width, centred with equal margins like the friend code sheet. */
const GROUP_WIDTH = 340;
const MIN_MARGIN = 20;
const OPTION_PADDING = 14;

/** Only album invites: a scanned friend code doesn't belong here. */
function parseScannedInvite(data: string): string | null {
  const scanned = parseScannedCode(data);
  return scanned?.kind === "invite" ? scanned.code : null;
}

/**
 * The "+" sheet: start a new album, or join one from an invite link or code.
 * Both doors into an album live side by side so people don't have to hunt.
 * The top-left button opens a scanner for an album's invite QR code, as in the
 * friend code sheet.
 */
export default function AddAlbumSheet() {
  const { colors } = useAppTheme();
  const [input, setInput] = useState("");
  const [touched, setTouched] = useState(false);
  const insets = useSafeAreaInsets();
  const bottomInset = useFormSheetBottomInset();

  const code = parseInviteInput(input);
  const showError = touched && input.trim().length > 0 && !code;

  const goTo = (href: Parameters<typeof router.push>[0]) => {
    router.dismiss();
    router.push(href);
  };

  const join = (value = code) => {
    if (!value) {
      setTouched(true);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }
    void Haptics.selectionAsync();
    goTo({ pathname: "/(home)/invite/[code]", params: { code: value } });
  };

  const paste = async () => {
    const text = await Clipboard.getStringAsync();
    setInput(text.trim());
    setTouched(true);
    const pasted = parseInviteInput(text);
    if (pasted) join(pasted);
  };

  return (
    <QrScanReveal
      groupWidth={GROUP_WIDTH}
      minMargin={MIN_MARGIN}
      // iOS adds the bottom safe area below the content, and the scanner bleeds into it.
      // On Android the content already reaches the screen's edge (see bottomInset).
      bleedBottom={Platform.OS === "ios" ? insets.bottom : 0}
      parse={parseScannedInvite}
      onScanned={(scanned) => join(scanned)}
      hint="Point at an album's invite code"
      rejectedHint="That isn't an album invite code."
      permissionText="Allow camera access to scan an album's invite code."
    >
      {(layout) => (
        <View
          style={[
            styles.content,
            // The heading shares the scan button's row; below it, the sides and bottom share one margin.
            {
              paddingHorizontal: layout.margin,
              paddingBottom: layout.paddingBottom + bottomInset,
            },
          ]}
          accessibilityElementsHidden={layout.hidden}
          importantForAccessibility={
            layout.hidden ? "no-hide-descendants" : "auto"
          }
        >
          <View style={styles.headingRow}>
            <Text
              style={[styles.heading, { color: colors.text }]}
              accessibilityRole="header"
            >
              Add an album
            </Text>
          </View>

          <OptionCard
            testID="add-create"
            icon="albumAdd"
            title="Create an album"
            subtitle="A shared space for a trip, party or any group"
            onPress={() => goTo("/(home)/new-album")}
          />

          <View style={styles.dividerRow}>
            <View
              style={[styles.divider, { backgroundColor: colors.border }]}
            />
            <Text style={[styles.dividerText, { color: colors.caption }]}>
              or join one
            </Text>
            <View
              style={[styles.divider, { backgroundColor: colors.border }]}
            />
          </View>

          <View
            style={[
              styles.inputRow,
              {
                backgroundColor: colors.surface,
                borderColor: showError ? colors.danger : colors.border,
              },
            ]}
          >
            <PlatformIcon name="ticket" size={20} color={colors.caption} />
            <TextInput
              testID="join-input"
              value={input}
              onChangeText={(text) => {
                setInput(text);
                if (touched) setTouched(false);
              }}
              onSubmitEditing={() => join()}
              onBlur={() => setTouched(true)}
              placeholder="Invite link or code"
              placeholderTextColor={colors.caption}
              selectionColor={colors.primary}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="join"
              accessibilityLabel="Invite link or code"
              style={[styles.input, { color: colors.text }]}
            />
            {input ? null : (
              <Pressable
                testID="join-paste"
                accessibilityRole="button"
                accessibilityLabel="Paste invite link"
                hitSlop={8}
                onPress={paste}
                style={({ pressed }) => [
                  styles.pasteButton,
                  { backgroundColor: colors.grey2 },
                  pressed && { opacity: 0.6 },
                ]}
              >
                <PlatformIcon name="paste" size={14} color={colors.text} />
                <Text style={[styles.pasteText, { color: colors.text }]}>
                  Paste
                </Text>
              </Pressable>
            )}
          </View>
          <Text
            style={[
              styles.hint,
              { color: showError ? colors.danger : colors.caption },
            ]}
          >
            {showError
              ? "That doesn't look like an invite link or code."
              : "Ask someone in the album for its invite link."}
          </Text>

          <Pressable
            testID="join-submit"
            accessibilityRole="button"
            accessibilityState={{ disabled: !code }}
            onPress={() => join()}
            style={({ pressed }) => [
              styles.joinButton,
              { backgroundColor: code ? colors.primary : colors.grey2 },
              pressed && code && { opacity: 0.85 },
            ]}
          >
            <Text
              style={[
                styles.joinText,
                { color: code ? "#FFFFFF" : colors.caption },
              ]}
            >
              Join album
            </Text>
          </Pressable>
        </View>
      )}
    </QrScanReveal>
  );
}

function OptionCard({
  icon,
  title,
  subtitle,
  onPress,
  testID,
}: {
  icon: PlatformIconName;
  title: string;
  subtitle: string;
  onPress: () => void;
  testID?: string;
}) {
  const { colors } = useAppTheme();

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityHint={subtitle}
      onPress={() => {
        void Haptics.selectionAsync();
        onPress();
      }}
      style={({ pressed }) => [
        styles.option,
        { backgroundColor: colors.surface, borderColor: colors.border },
        pressed && { opacity: 0.8 },
      ]}
    >
      <View style={[styles.optionIcon, { backgroundColor: colors.primary }]}>
        <PlatformIcon name={icon} size={22} color="#FFFFFF" />
      </View>
      <View style={styles.optionText}>
        <Text style={[styles.optionTitle, { color: colors.text }]}>
          {title}
        </Text>
        <Text style={[styles.optionSubtitle, { color: colors.caption }]}>
          {subtitle}
        </Text>
      </View>
      <PlatformIcon name="chevronRight" size={14} color={colors.caption} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingTop: SCAN_TOGGLE_INSET,
    gap: 12,
  },
  headingRow: {
    height: SCAN_TOGGLE_SIZE,
    // Clear of the scan button on the left, and the same on the right to stay centred.
    marginHorizontal: SCAN_TOGGLE_SIZE,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  heading: {
    fontSize: 20,
    fontWeight: "800",
    letterSpacing: -0.4,
  },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: OPTION_PADDING,
    ...sheetCorner(),
    borderWidth: StyleSheet.hairlineWidth,
  },
  optionIcon: {
    width: 44,
    height: 44,
    // Concentric with the card around it.
    ...sheetCorner(concentricRadius(SHEET_CARD_RADIUS, OPTION_PADDING)),
    alignItems: "center",
    justifyContent: "center",
  },
  optionText: {
    flex: 1,
    gap: 2,
  },
  optionTitle: {
    fontSize: 17,
    fontWeight: "600",
  },
  optionSubtitle: {
    fontSize: 14,
  },
  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginVertical: 8,
  },
  divider: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
  },
  dividerText: {
    fontSize: 13,
    fontWeight: "500",
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    height: 54,
    paddingHorizontal: 16,
    ...sheetCorner(),
    borderWidth: 1,
  },
  input: {
    flex: 1,
    height: "100%",
    fontSize: 16,
  },
  pasteButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  pasteText: {
    fontSize: 14,
    fontWeight: "600",
  },
  hint: {
    fontSize: 13,
    paddingHorizontal: 4,
  },
  joinButton: {
    height: 54,
    borderRadius: 27,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  joinText: {
    fontSize: 17,
    fontWeight: "600",
  },
});

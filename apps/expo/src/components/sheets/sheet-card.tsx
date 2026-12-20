import { useAppTheme } from "@/src/context/AppThemeContext";
import type { AppThemeColors } from "@/src/constants/styles";
import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { SHEET_CARD_PADDING, SHEET_CARD_RADIUS, sheetCorner } from "./sheet-metrics";

/**
 * A card's surface inside a sheet: opaque, hairline border, concentric corners.
 * A plain style object, so native `@expo/ui` views (`Column`, `Row`) can use it
 * as well as React Native ones.
 */
export function sheetCardStyle(colors: AppThemeColors, radius: number = SHEET_CARD_RADIUS) {
    return {
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderWidth: StyleSheet.hairlineWidth,
        ...sheetCorner(radius),
    };
}

interface SheetCardProps {
    children?: ReactNode;
    /** Inner padding; defaults to the sheet card padding. Pass 0 for edge-to-edge rows. */
    padding?: number;
    style?: StyleProp<ViewStyle>;
    testID?: string;
}

/** A React Native card for sheet content. */
export function SheetCard({ children, padding = SHEET_CARD_PADDING, style, testID }: SheetCardProps) {
    const { colors } = useAppTheme();
    return (
        <View testID={testID} style={[sheetCardStyle(colors), { padding }, style]}>
            {children}
        </View>
    );
}

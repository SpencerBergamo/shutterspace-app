import type { PlatformIconName } from "@/src/components/PlatformIcon/platform-icon.types";
import type { AppThemeColors } from "@/src/constants/styles";

export interface SettingsRowProps {
    title: string;
    icon: PlatformIconName;
    onPress?: () => void;
    /** Secondary text shown at the trailing edge, e.g. a size or current setting. */
    value?: string;
    destructive?: boolean;
    /** Greys the row out and tags it, for features that aren't built yet. */
    comingSoon?: boolean;
    /** Highlights the row as the current pane, in the tablet Settings sidebar. */
    selected?: boolean;
    colors: AppThemeColors;
}

export interface SettingsProfileRowProps {
    nickname?: string;
    email?: string;
    avatarKey?: string;
    onPress: () => void;
    /** Highlights the row as the current pane, in the tablet Settings sidebar. */
    selected?: boolean;
    colors: AppThemeColors;
}

export interface SettingsPickerOption<T extends string> {
    label: string;
    value: T;
}

/** A row that shows its current value and opens a native menu to change it. */
export interface SettingsPickerRowProps<T extends string> {
    title: string;
    icon: PlatformIconName;
    value: T;
    options: SettingsPickerOption<T>[];
    onChange: (value: T) => void;
    colors: AppThemeColors;
}

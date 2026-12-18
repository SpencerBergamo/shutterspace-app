import type { PlatformIconName } from "@/src/components/PlatformIcon/platform-icon.types";
import type { AppThemeColors } from "@/src/constants/styles";

export interface SettingsRowProps {
    title: string;
    icon: PlatformIconName;
    onPress?: () => void;
    destructive?: boolean;
    /** Greys the row out and tags it, for features that aren't built yet. */
    comingSoon?: boolean;
    colors: AppThemeColors;
}

export interface SettingsProfileRowProps {
    nickname?: string;
    email?: string;
    avatarKey?: string;
    onPress: () => void;
    colors: AppThemeColors;
}

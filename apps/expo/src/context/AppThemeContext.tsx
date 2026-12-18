import {
    AppContainerStyles,
    AppTextStyles,
    AppThemeColors,
    createContainerStyles,
    createTextInputStyles,
    createTextStyles,
    Dark,
    Light,
} from "@/src/constants/styles";
import {
    DarkTheme,
    DefaultTheme,
    ThemeProvider as NavigationThemeProvider,
    type Theme as NavigationTheme,
} from "expo-router/react-navigation";
import Storage from "expo-sqlite/kv-store";
import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { Appearance, TextStyle, useColorScheme } from "react-native";

type ColorScheme = "light" | "dark";

/** The user's appearance choice: follow the device, or force light/dark. */
export type ThemePreference = "system" | "light" | "dark";

const THEME_PREFERENCE_KEY = "appearance.themePreference";

function readThemePreference(): ThemePreference {
    const stored = Storage.getItemSync(THEME_PREFERENCE_KEY);
    return stored === "light" || stored === "dark" ? stored : "system";
}

// Overriding the app-wide scheme makes useColorScheme(), native alerts, menus and
// @expo/ui hosts all follow the choice, not just our own styles.
function applyThemePreference(preference: ThemePreference) {
    Appearance.setColorScheme(preference === "system" ? "unspecified" : preference);
}

interface AppThemeContextType {
    colorScheme: ColorScheme;
    isDark: boolean;
    colors: AppThemeColors;
    textStyles: AppTextStyles;
    containerStyles: AppContainerStyles;
    textInputStyles: TextStyle;
    themePreference: ThemePreference;
    setThemePreference: (preference: ThemePreference) => void;
}

const AppThemeContext = createContext<AppThemeContextType | null>(null);

// Native headers, toolbars and screen backgrounds read the navigation theme, so it must follow ours.
function createNavigationTheme(isDark: boolean, colors: AppThemeColors): NavigationTheme {
    const base = isDark ? DarkTheme : DefaultTheme;
    return {
        ...base,
        dark: isDark,
        colors: {
            ...base.colors,
            primary: colors.primary,
            background: colors.background,
            card: colors.background,
            text: colors.text,
            border: colors.border,
            notification: colors.danger,
        },
    };
}

export const AppThemeProvider = ({ children }: { children: React.ReactNode }) => {
    // Read and apply synchronously on first render so a forced scheme never flashes.
    const [themePreference, setThemePreferenceState] = useState<ThemePreference>(() => {
        const preference = readThemePreference();
        applyThemePreference(preference);
        return preference;
    });

    const setThemePreference = useCallback((preference: ThemePreference) => {
        applyThemePreference(preference);
        Storage.setItemSync(THEME_PREFERENCE_KEY, preference);
        setThemePreferenceState(preference);
    }, []);

    const systemScheme = useColorScheme();
    const colorScheme: ColorScheme = systemScheme === "dark" ? "dark" : "light";

    const { value, navigationTheme } = useMemo(() => {
        const isDark = colorScheme === "dark";
        const colors = isDark ? Dark : Light;
        return {
            value: {
                colorScheme,
                isDark,
                colors,
                textStyles: createTextStyles(colors),
                containerStyles: createContainerStyles(colors),
                textInputStyles: createTextInputStyles(colors),
                themePreference,
                setThemePreference,
            } satisfies AppThemeContextType,
            navigationTheme: createNavigationTheme(isDark, colors),
        };
    }, [colorScheme, themePreference, setThemePreference]);

    return (
        <AppThemeContext.Provider value={value}>
            <NavigationThemeProvider value={navigationTheme}>
                {children}
            </NavigationThemeProvider>
        </AppThemeContext.Provider>
    );
};

export function useAppTheme() {
    const context = useContext(AppThemeContext);
    if (!context) {
        throw new Error("useAppTheme must be used within a AppThemeProvider");
    }
    return context;
}

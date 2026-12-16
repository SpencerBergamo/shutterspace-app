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
import { createContext, useContext, useMemo } from "react";
import { TextStyle, useColorScheme } from "react-native";

type ColorScheme = "light" | "dark";

interface AppThemeContextType {
    colorScheme: ColorScheme;
    isDark: boolean;
    colors: AppThemeColors;
    textStyles: AppTextStyles;
    containerStyles: AppContainerStyles;
    textInputStyles: TextStyle;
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
            } satisfies AppThemeContextType,
            navigationTheme: createNavigationTheme(isDark, colors),
        };
    }, [colorScheme]);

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

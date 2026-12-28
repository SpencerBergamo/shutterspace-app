import { SettingsSidebar, settingsPaneForPath, type SettingsPane } from "@/src/components/Settings/settings-sidebar";
import { SETTINGS_SECTIONS, isSettingsSection } from "@/src/components/Settings/settings-sections";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { useIsTablet } from "@/src/hooks/use-is-tablet";
import { usePathname } from "expo-router";
import { CommonActions, type NavigationProp, type ParamListBase } from "expo-router/react-navigation";
import { Stack } from "expo-router/stack";
import { useRef } from "react";
import { Platform, StyleSheet, View } from "react-native";

/** The detail-stack route each sidebar row resets to. */
const PANE_ROUTES: Record<SettingsPane, { name: string; params?: object }> = {
    profile: { name: "edit-profile" },
    account: { name: "index" },
    preferences: { name: "[section]", params: { section: "preferences" } },
    support: { name: "[section]", params: { section: "support" } },
    "delete-account": { name: "delete-account" },
};

/**
 * Phones: one stack, opening on the full settings list.
 *
 * Tablets: the sidebar on the left, and this stack on the right as the detail
 * pane, like the system Settings app. A sidebar pick resets the detail stack
 * to that one screen, so its panes never show a back button to each other;
 * screens pushed from a pane (Report a Problem) still get one.
 */
export default function SettingsLayout() {
    const { colors } = useAppTheme();
    const { isTablet } = useIsTablet();
    const pathname = usePathname();
    // Any screen's navigation in the detail stack; dispatching to it acts on the stack.
    const detailNavigation = useRef<NavigationProp<ParamListBase> | null>(null);

    const stack = (
        <Stack
            screenOptions={{
                headerShown: true,
                // As in the home stack: Android doesn't inset content under a transparent header.
                headerTransparent: Platform.OS === "ios",
                headerStyle: Platform.OS === "ios" ? undefined : { backgroundColor: colors.background },
                headerShadowVisible: false,
                headerBackButtonDisplayMode: "minimal",
                headerTitleStyle: { color: colors.text },
                contentStyle: { backgroundColor: colors.background },
                ...(isTablet ? { headerLargeTitleEnabled: false } : null),
            }}
            screenListeners={({ navigation }) => {
                detailNavigation.current = navigation as NavigationProp<ParamListBase>;
                return {};
            }}
        >
            <Stack.Screen
                name="index"
                options={{
                    title: isTablet ? "Account" : "Settings",
                    headerLargeTitleEnabled: false,
                }}
            />
            <Stack.Screen
                name="[section]"
                options={({ route }) => {
                    const section = (route.params as { section?: unknown } | undefined)?.section;
                    return { title: isSettingsSection(section) ? SETTINGS_SECTIONS[section] : "" };
                }}
            />
            <Stack.Screen
                name="edit-profile"
                options={{
                    title: "Edit Profile",
                }}
            />
            <Stack.Screen
                name="delete-account"
                options={{
                    title: "",
                }}
            />
            <Stack.Screen
                name="contact-us"
                options={{
                    title: "Contact Us",
                }}
            />
        </Stack>
    );

    if (!isTablet) return stack;

    const selectPane = (pane: SettingsPane) => {
        // Unsaved Edit Profile changes still get their prompt: reset fires beforeRemove.
        detailNavigation.current?.dispatch(CommonActions.reset({ index: 0, routes: [PANE_ROUTES[pane]] }));
    };

    return (
        <View style={[styles.split, { backgroundColor: colors.background }]}>
            <SettingsSidebar active={settingsPaneForPath(pathname)} onSelect={selectPane} />
            <View style={styles.detail}>{stack}</View>
        </View>
    );
}

const styles = StyleSheet.create({
    split: {
        flex: 1,
        flexDirection: "row",
    },
    detail: {
        flex: 1,
    },
});

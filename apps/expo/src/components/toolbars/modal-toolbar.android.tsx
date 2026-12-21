import { toolbarIcon } from "@/src/components/PlatformIcon/toolbar-icon";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { Stack } from "expo-router";
import { HeaderTextButton } from "./android/header-text-button";
import type { ModalToolbarProps } from "./modal-toolbar.types";

/**
 * A modal's header, as a Material full-screen dialog: X leading (for Cancel too),
 * the commit action as a text button trailing.
 */
export function ModalToolbar({ dismiss, confirm }: ModalToolbarProps) {
    const { colors } = useAppTheme();

    return (
        <>
            <Stack.Toolbar placement="left">
                <Stack.Toolbar.Button
                    icon={toolbarIcon("close")}
                    accessibilityLabel={dismiss.accessibilityLabel ?? (dismiss.kind === "cancel" ? "Cancel" : "Close")}
                    onPress={dismiss.onPress}
                />
            </Stack.Toolbar>

            {confirm ? (
                <Stack.Toolbar placement="right">
                    <HeaderTextButton
                        label={confirm.label}
                        color={colors.primary}
                        disabled={confirm.disabled}
                        onPress={confirm.onPress}
                    />
                </Stack.Toolbar>
            ) : null}
        </>
    );
}

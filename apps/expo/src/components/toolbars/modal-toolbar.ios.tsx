import { toolbarIcon } from "@/src/components/PlatformIcon/toolbar-icon";
import { Stack } from "expo-router";
import type { ModalToolbarProps } from "./modal-toolbar.types";

/** A modal's header: Cancel or X leading, a ✓ done button trailing. */
export function ModalToolbar({ dismiss, confirm }: ModalToolbarProps) {
    return (
        <>
            <Stack.Toolbar placement="left">
                {dismiss.kind === "cancel" ? (
                    <Stack.Toolbar.Button accessibilityLabel={dismiss.accessibilityLabel} onPress={dismiss.onPress}>
                        <Stack.Toolbar.Label>Cancel</Stack.Toolbar.Label>
                    </Stack.Toolbar.Button>
                ) : (
                    <Stack.Toolbar.Button
                        icon={toolbarIcon("close")}
                        accessibilityLabel={dismiss.accessibilityLabel ?? "Close"}
                        onPress={dismiss.onPress}
                    />
                )}
            </Stack.Toolbar>

            {confirm ? (
                <Stack.Toolbar placement="right">
                    <Stack.Toolbar.Button
                        icon={toolbarIcon("checkmark")}
                        accessibilityLabel={confirm.accessibilityLabel ?? confirm.label}
                        variant="done"
                        disabled={confirm.disabled}
                        onPress={confirm.onPress}
                    />
                </Stack.Toolbar>
            ) : null}
        </>
    );
}

import { toolbarIcon } from "@/src/components/PlatformIcon/toolbar-icon";
import { Stack } from "expo-router";
import type { FriendsToolbarProps } from "./friends-toolbar.types";

/** Trailing header item: my code and the scanner. */
export function FriendsToolbar({ onShowCode }: FriendsToolbarProps) {
    return (
        <Stack.Toolbar placement="right">
            <Stack.Toolbar.Button icon={toolbarIcon("qrcode")} accessibilityLabel="My code and scanner" onPress={onShowCode} />
        </Stack.Toolbar>
    );
}

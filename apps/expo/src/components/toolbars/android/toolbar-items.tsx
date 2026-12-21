import type { PlatformIconName } from "@/src/components/PlatformIcon/platform-icon.types";
import { toolbarIcon } from "@/src/components/PlatformIcon/toolbar-icon";
import {
    DropdownMenu,
    DropdownMenuItem,
    Icon,
    IconButton,
    Text,
} from "@expo/ui/jetpack-compose";
import { background } from "@expo/ui/jetpack-compose/modifiers";
import { createContext, use, useState, type ReactNode } from "react";
import type { ColorValue, ImageSourcePropType } from "react-native";

/**
 * Android menus drawn with @expo/ui Compose components, for places where
 * `Stack.Toolbar`'s own items fall short (header menus that need their own
 * colors, and FAB menus). They must render inside a Compose `Host`: every Android
 * `<Stack.Toolbar placement="left" | "right">` has one, and so does each FAB.
 */

export type ToolbarColors = { tint: ColorValue; background: ColorValue };
const ToolbarColorsContext = createContext<ToolbarColors | null>(null);

/**
 * Colors for the items below: `tint` for icons and menu text, `background` for
 * menus. `FabMenu` provides them; a header wraps its items in this, because
 * `Stack.Toolbar.Menu` on Android borrows the header's colors (a transparent
 * header gives it a see-through menu).
 */
export function ToolbarColorsProvider({ children, ...colors }: ToolbarColors & { children: ReactNode }) {
    return <ToolbarColorsContext value={colors}>{children}</ToolbarColorsContext>;
}

function useToolbarColors(): ToolbarColors {
    const colors = use(ToolbarColorsContext);
    if (!colors) throw new Error("Toolbar items must be inside <ToolbarColorsProvider>.");
    return colors;
}

const source = (name: PlatformIconName) => toolbarIcon(name) as ImageSourcePropType;

/** Closes the menu once one of its items runs. */
const CloseMenuContext = createContext<() => void>(() => {});

export function ToolbarMenu({
    icon,
    label,
    tintColor,
    children,
}: {
    icon: PlatformIconName;
    label: string;
    tintColor?: ColorValue;
    children: ReactNode;
}) {
    const colors = useToolbarColors();
    const [expanded, setExpanded] = useState(false);

    return (
        <DropdownMenu expanded={expanded} onDismissRequest={() => setExpanded(false)} color={colors.background}>
            <DropdownMenu.Trigger>
                <IconButton onClick={() => setExpanded(true)}>
                    <Icon source={source(icon)} tint={tintColor ?? colors.tint} size={24} contentDescription={label} />
                </IconButton>
            </DropdownMenu.Trigger>
            <DropdownMenu.Items>
                <CloseMenuContext value={() => setExpanded(false)}>{children}</CloseMenuContext>
            </DropdownMenu.Items>
        </DropdownMenu>
    );
}

/** Lets `ToolbarMenuItem`s in a custom menu (e.g. `FabMenu`) close it once they run. */
export function ToolbarMenuItems({ onClose, children }: { onClose: () => void; children: ReactNode }) {
    return <CloseMenuContext value={onClose}>{children}</CloseMenuContext>;
}

export function ToolbarMenuItem({
    icon,
    onPress,
    selected = false,
    disabled = false,
    children,
}: {
    icon?: PlatformIconName;
    onPress: () => void;
    /** Shows a trailing checkmark (the current choice in a picker-style menu). */
    selected?: boolean;
    disabled?: boolean;
    children: string;
}) {
    const colors = useToolbarColors();
    const close = use(CloseMenuContext);

    return (
        <DropdownMenuItem
            enabled={!disabled}
            onClick={() => {
                close();
                onPress();
            }}
            modifiers={[background(colors.background)]}
        >
            <DropdownMenuItem.Text>
                <Text color={typeof colors.tint === "string" ? colors.tint : undefined}>{children}</Text>
            </DropdownMenuItem.Text>
            {icon ? (
                <DropdownMenuItem.LeadingIcon>
                    <Icon source={source(icon)} tint={colors.tint} size={24} />
                </DropdownMenuItem.LeadingIcon>
            ) : null}
            {selected ? (
                <DropdownMenuItem.TrailingIcon>
                    <Icon source={source("checkmark")} tint={colors.tint} size={20} />
                </DropdownMenuItem.TrailingIcon>
            ) : null}
        </DropdownMenuItem>
    );
}

import type { PlatformIconName } from "@/src/components/PlatformIcon/platform-icon.types";
import { toolbarIcon } from "@/src/components/PlatformIcon/toolbar-icon";
import {
    DropdownMenu,
    DropdownMenuItem,
    FilledTonalIconButton,
    HorizontalFloatingToolbar,
    Icon,
    IconButton,
    Text,
} from "@expo/ui/jetpack-compose";
import { background } from "@expo/ui/jetpack-compose/modifiers";
import { createContext, use, useState, type ReactNode } from "react";
import type { ColorValue, ImageSourcePropType } from "react-native";

/**
 * Android toolbar items drawn with @expo/ui Compose components, for places where
 * `Stack.Toolbar`'s own items fall short (the floating bottom toolbar, and header
 * menus that need their own colors). They must render inside a Compose `Host`:
 * `FloatingBottomToolbar` has one, and so does every Android
 * `<Stack.Toolbar placement="left" | "right">`.
 */

export type ToolbarColors = { tint: ColorValue; background: ColorValue };
const ToolbarColorsContext = createContext<ToolbarColors | null>(null);

/**
 * Colors for the items below: `tint` for icons and menu text, `background` for
 * menus. `FloatingBottomToolbar` provides them; a header wraps its items in this,
 * because `Stack.Toolbar.Menu` on Android borrows the header's colors (a
 * transparent header gives it a see-through menu).
 */
export function ToolbarColorsProvider({ children, ...colors }: ToolbarColors & { children: ReactNode }) {
    return <ToolbarColorsContext value={colors}>{children}</ToolbarColorsContext>;
}

function useToolbarColors(): ToolbarColors {
    const colors = use(ToolbarColorsContext);
    if (!colors) throw new Error("Toolbar items must be inside <FloatingBottomToolbar> or <ToolbarColorsProvider>.");
    return colors;
}

const source = (name: PlatformIconName) => toolbarIcon(name) as ImageSourcePropType;

export function ToolbarIconButton({
    icon,
    label,
    onPress,
    tintColor,
    disabled,
    prominent = false,
}: {
    icon: PlatformIconName;
    label: string;
    onPress: () => void;
    tintColor?: ColorValue;
    disabled?: boolean;
    /** The screen's main action: a filled tonal button, like `variant="prominent"` on iOS. */
    prominent?: boolean;
}) {
    const colors = useToolbarColors();
    const Button = prominent ? FilledTonalIconButton : IconButton;
    return (
        <Button onClick={onPress} enabled={!disabled}>
            <Icon source={source(icon)} tint={tintColor ?? colors.tint} size={24} contentDescription={label} />
        </Button>
    );
}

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

/**
 * The floating toolbar's FAB, opening a menu of `ToolbarMenuItem`s. Goes inside
 * `FloatingBottomToolbar` (set its `fabColor`); the menu anchors to the FAB.
 */
export function ToolbarFabMenu({
    icon,
    label,
    iconColor = "#FFFFFF",
    children,
}: {
    icon: PlatformIconName;
    label: string;
    /** The icon on the FAB; pick one that reads on `fabColor`. */
    iconColor?: ColorValue;
    children: ReactNode;
}) {
    const colors = useToolbarColors();
    const [expanded, setExpanded] = useState(false);

    return (
        <HorizontalFloatingToolbar.FloatingActionButton onPress={() => setExpanded(true)}>
            <DropdownMenu expanded={expanded} onDismissRequest={() => setExpanded(false)} color={colors.background}>
                <DropdownMenu.Trigger>
                    <Icon source={source(icon)} tint={iconColor} size={24} contentDescription={label} />
                </DropdownMenu.Trigger>
                <DropdownMenu.Items>
                    <CloseMenuContext value={() => setExpanded(false)}>{children}</CloseMenuContext>
                </DropdownMenu.Items>
            </DropdownMenu>
        </HorizontalFloatingToolbar.FloatingActionButton>
    );
}

export function ToolbarMenuItem({
    icon,
    onPress,
    children,
}: {
    icon?: PlatformIconName;
    onPress: () => void;
    children: string;
}) {
    const colors = useToolbarColors();
    const close = use(CloseMenuContext);

    return (
        <DropdownMenuItem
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
        </DropdownMenuItem>
    );
}
